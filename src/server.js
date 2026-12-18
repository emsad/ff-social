import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as DB from './db.js';
import * as S from './posts.js';
import * as LI from './linkedin.js';
import * as IG from './instagram.js';
import * as TH from './threads.js';
import * as YT from './youtube.js';
import * as TT from './tiktok.js';
import { handleMcp } from './mcp.js';
import * as E from './engage.js';
import * as AI from './ai.js';
import * as LIR from './li.js';
import { send, readJson, HttpError, parseCookies, safeEqual, rid, nowIso } from './util.js';

const PORT = Number(process.env.PORT || 8080);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const API_TOKEN = process.env.API_TOKEN || '';
const SESSION_SECRET = process.env.SESSION_SECRET || API_TOKEN || rid(32);
const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const SESSION_DAYS = 30;
const BOOT_ID = Date.now().toString(36);

if (!ADMIN_PASSWORD || !API_TOKEN) console.warn('⚠️  ADMIN_PASSWORD o API_TOKEN non impostati.');

// ---------- sessione ----------
function sign(v) { return crypto.createHmac('sha256', SESSION_SECRET).update(v).digest('base64url'); }
const sessionVersion = () => DB.getSetting('session_version', '1');
function makeSession() {
  const v = Buffer.from(JSON.stringify({ exp: Date.now() + SESSION_DAYS * 86400000, sv: sessionVersion() })).toString('base64url');
  return `${v}.${sign(v)}`;
}
function validSession(c) {
  if (!c) return false;
  const [v, s] = c.split('.');
  if (!v || !s || !safeEqual(sign(v), s)) return false;
  try {
    const d = JSON.parse(Buffer.from(v, 'base64url').toString());
    return d.exp > Date.now() && String(d.sv || '1') === sessionVersion();
  } catch { return false; }
}

// ---------- password (hash scrypt in settings; fallback su ADMIN_PASSWORD) ----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `scrypt$${salt}$${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
function checkPassword(pw) {
  const stored = DB.getSetting('admin_password_hash');
  if (stored) {
    const [, salt, hash] = stored.split('$');
    return safeEqual(crypto.scryptSync(String(pw), salt, 64).toString('hex'), hash);
  }
  return !!ADMIN_PASSWORD && safeEqual(pw, ADMIN_PASSWORD);
}
function isAuthed(req) {
  const auth = req.headers.authorization || '';
  if (API_TOKEN && auth.startsWith('Bearer ') && safeEqual(auth.slice(7), API_TOKEN)) return true;
  return validSession(parseCookies(req.headers.cookie).ffs);
}

// ---------- OAuth state ----------
const states = new Map();
function newState(provider) {
  const s = rid(16);
  states.set(s, { provider, exp: Date.now() + 15 * 60000 });
  return s;
}
function takeState(s, provider) {
  const v = states.get(s);
  states.delete(s);
  return v && v.provider === provider && v.exp > Date.now();
}

// ---------- static ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
function serveStatic(res, file) {
  const p = path.join(PUBLIC_DIR, file);
  if (!p.startsWith(PUBLIC_DIR) || !fs.existsSync(p)) return send(res, 404, 'Non trovato');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(p).pipe(res);
}

function serveMedia(req, res, id, ext) {
  const m = DB.getMedia(id);
  if (!m || m.ext !== ext) return send(res, 404, 'Non trovato');
  const file = DB.mediaPath(m);
  if (!fs.existsSync(file)) return send(res, 404, 'File mancante');
  const size = fs.statSync(file).size;
  const range = req.headers.range;
  const headers = { 'Content-Type': m.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400' };
  if (range) {
    const mm = range.match(/bytes=(\d*)-(\d*)/);
    let start = mm && mm[1] ? Number(mm[1]) : 0;
    let end = mm && mm[2] ? Number(mm[2]) : size - 1;
    if (mm && !mm[1] && mm[2]) { start = size - Number(mm[2]); end = size - 1; }
    if (start >= size || end >= size || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'Content-Length': size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

function oauthResultPage(res, ok, msg) {
  const html = `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="2;url=/#connessioni">
<body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0;background:#f6f6f4">
<div style="text-align:center"><div style="font-size:42px">${ok ? '✅' : '⚠️'}</div><p style="font-size:17px">${msg.replace(/</g, '&lt;')}</p><p style="color:#888">Torno al pannello…</p></div>`;
  send(res, 200, html, { 'Content-Type': 'text/html; charset=utf-8' });
}

const SECRET_KEYS = ['linkedin_client_secret', 'instagram_app_secret', 'threads_app_secret', 'youtube_client_secret', 'openrouter_api_key'];
const SETTING_KEYS = ['youtube_client_id', 'youtube_client_secret', 'linkedin_client_id', 'linkedin_client_secret', 'instagram_app_id', 'instagram_app_secret', 'threads_app_id', 'threads_app_secret', 'linkedin_version', 'instagram_version', 'openrouter_api_key', 'ai_model', 'ai_enabled', 'ai_autohide', 'ai_tone'];

// ---------- router ----------
async function route(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const m = req.method;

  if (p === '/health') return send(res, 200, { ok: true, time: nowIso() });

  // media pubblici (servono a Instagram per scaricarli)
  let mm = p.match(/^\/m\/([a-f0-9]+)\.([a-z0-9]+)$/);
  if (mm && (m === 'GET' || m === 'HEAD')) return serveMedia(req, res, mm[1], mm[2]);

  // MCP (token nel percorso, perché i connettori non inviano header personalizzati)
  mm = p.match(/^\/mcp\/([^/]+)\/?$/);
  if (mm) {
    if (!API_TOKEN || !safeEqual(mm[1], API_TOKEN)) return send(res, 401, { error: 'Token MCP non valido' });
    if (m !== 'POST') return send(res, 405, { error: 'Usa POST' }, { Allow: 'POST' });
    const body = await readJson(req, 12 * 1024 * 1024);
    const out = await handleMcp(body);
    if (!out) { res.writeHead(202); return res.end(); }
    return send(res, 200, out);
  }

  // login
  if (p === '/login' && m === 'POST') {
    const b = await readJson(req);
    if (!checkPassword(b.password || '')) {
      await new Promise((r) => setTimeout(r, 800));
      return send(res, 401, { error: 'Password errata' });
    }
    return send(res, 200, { ok: true }, { 'Set-Cookie': `ffs=${makeSession()}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}` });
  }
  if (p === '/logout') {
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'ffs=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' });
  }

  const authed = isAuthed(req);

  if (m === 'GET' && (p === '/' || p === '/index.html')) return serveStatic(res, authed ? 'index.html' : 'login.html');
  if (m === 'GET' && /^\/(assets)\//.test(p)) return serveStatic(res, p.slice(1));
  if (m === 'GET' && p === '/manifest.webmanifest') return serveStatic(res, 'manifest.webmanifest');
  if (m === 'GET' && p === '/favicon.svg') return serveStatic(res, 'assets/favicon.svg');

  // OAuth
  mm = p.match(/^\/oauth\/(linkedin|instagram|threads|youtube)\/(start|callback)$/);
  if (mm) {
    if (!authed) { res.writeHead(302, { Location: '/' }); return res.end(); }
    const [, prov, step] = mm;
    const P = { linkedin: LI, instagram: IG, threads: TH, youtube: YT }[prov];
    if (step === 'start') {
      try {
        res.writeHead(302, { Location: P.authUrl(S.BASE_URL, newState(prov)) });
        return res.end();
      } catch (e) { return oauthResultPage(res, false, e.message); }
    }
    const err = url.searchParams.get('error_description') || url.searchParams.get('error');
    if (err) return oauthResultPage(res, false, `Autorizzazione annullata: ${err}`);
    if (!takeState(url.searchParams.get('state'), prov)) return oauthResultPage(res, false, 'Sessione di collegamento scaduta, riprova.');
    try {
      await P.handleCallback(S.BASE_URL, url.searchParams.get('code'));
      DB.log(null, prov, 'success', 'Account collegato');
      return oauthResultPage(res, true, `${{ linkedin: 'LinkedIn', instagram: 'Instagram', threads: 'Threads', youtube: 'YouTube' }[prov]} collegato!`);
    } catch (e) {
      DB.log(null, prov, 'error', `Collegamento fallito: ${e.message}`);
      return oauthResultPage(res, false, e.message);
    }
  }

  if (!p.startsWith('/api/')) return send(res, 404, 'Non trovato');
  if (!authed) return send(res, 401, { error: 'Non autenticato' });

  // ---- API ----
  if (p === '/api/status' && m === 'GET') {
    return send(res, 200, {
      connections: S.connectionStatus(),
      comments: E.commentCounts(),
      linkedin_todo: S.linkedinReminders().length,
      li_radar: LIR.stats(),
      li_profile: JSON.parse(DB.getSetting('li_profile', '{}') || '{}'),
      version: BOOT_ID,
      base_url: S.BASE_URL,
      mcp_url: `${S.BASE_URL}/mcp/${API_TOKEN}`,
      redirects: { linkedin: LI.redirectUri(S.BASE_URL), instagram: IG.redirectUri(S.BASE_URL), threads: TH.redirectUri(S.BASE_URL), youtube: YT.redirectUri(S.BASE_URL) },
    });
  }

  if (p === '/api/password' && m === 'POST') {
    const b = await readJson(req);
    if (!checkPassword(b.current || '')) { await new Promise((r) => setTimeout(r, 800)); throw new HttpError(403, 'La password attuale non è corretta'); }
    const next = String(b.next || '');
    if (next.length < 10) throw new HttpError(400, 'La nuova password deve avere almeno 10 caratteri');
    DB.setSetting('admin_password_hash', hashPassword(next));
    DB.setSetting('session_version', String(Number(sessionVersion()) + 1));
    DB.log(null, null, 'info', 'Password di accesso cambiata');
    return send(res, 200, { ok: true }, { 'Set-Cookie': `ffs=${makeSession()}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}` });
  }

  if (p === '/api/settings') {
    if (m === 'GET') {
      const out = {};
      for (const k of SETTING_KEYS) {
        const v = DB.getSetting(k);
        out[k] = SECRET_KEYS.includes(k) ? (v ? '••••••' + v.slice(-4) : '') : v;
      }
      return send(res, 200, out);
    }
    if (m === 'PUT') {
      const b = await readJson(req);
      for (const k of SETTING_KEYS) {
        if (!(k in b)) continue;
        if (SECRET_KEYS.includes(k) && String(b[k]).startsWith('••••')) continue;
        DB.setSetting(k, String(b[k]).trim());
      }
      return send(res, 200, { ok: true });
    }
  }

  mm = p.match(/^\/api\/disconnect\/(linkedin|instagram|threads|youtube)$/);
  if (mm && m === 'POST') { DB.deleteToken(mm[1]); if (mm[1] === 'youtube') YT.disconnect(); return send(res, 200, { ok: true }); }
  if (p === '/api/youtube' && m === 'GET') return send(res, 200, { connected: YT.status().connected, videos: YT.listVideos(Math.min(365, Number(url.searchParams.get('days') || 90))), followers: E.listFollowers(Math.min(365, Number(url.searchParams.get('days') || 90)) + 1).filter((x) => x.channel === 'youtube') });
  if (p === '/api/tiktok' && m === 'GET') { const dd = Math.min(365, Number(url.searchParams.get('days') || 90)); return send(res, 200, { videos: TT.listVideos(dd), followers: E.listFollowers(dd + 1).filter((x) => x.channel === 'tiktok') }); }
  if (p === '/api/tiktok' && m === 'POST') { const b = await readJson(req); const r = TT.saveVideos(b.videos); if (Number(b.followers) >= 0 && b.followers !== null && b.followers !== undefined) E.saveFollowers('tiktok', Number(b.followers)); return send(res, 200, r); }
  if (p === '/api/youtube/refresh' && m === 'POST') return send(res, 200, await YT.tick({ force: true }));

  if (p === '/api/posts') {
    if (m === 'GET') {
      const list = DB.listPosts({ from: url.searchParams.get('from') || undefined, to: url.searchParams.get('to') || undefined, status: url.searchParams.get('status') || undefined });
      return send(res, 200, list.map(S.postOut));
    }
    if (m === 'POST') return send(res, 201, S.postOut(S.createPost(await readJson(req))));
  }

  if (p === '/api/linkedin/import' && m === 'POST') { const b = await readJson(req); return send(res, 200, S.importLinkedin(b.text, b.post_id)); }
  if (p === '/api/li/stats-todo' && m === 'GET') return send(res, 200, S.linkedinAutoTodo());
  if (p === '/api/li/profile' && m === 'POST') { const b = await readJson(req); return send(res, 200, S.importLinkedinProfile(b.text)); }
  if (p === '/api/linkedin/reminders' && m === 'GET') return send(res, 200, S.linkedinReminders());
  mm = p.match(/^\/api\/posts\/(\d+)\/history$/);
  if (mm && m === 'GET') return send(res, 200, DB.db.prepare('SELECT channel, data, created_at FROM metrics_history WHERE post_id=? ORDER BY created_at').all(Number(mm[1])).map((h) => ({ ...h, data: JSON.parse(h.data) })));
  mm = p.match(/^\/api\/posts\/(\d+)\/linkedin-metrics$/);
  if (mm && (m === 'PUT' || m === 'POST')) return send(res, 200, S.postOut(S.setLinkedinMetrics(Number(mm[1]), await readJson(req))));

  mm = p.match(/^\/api\/posts\/(\d+)(?:\/(publish|duplicate|metrics))?$/);
  if (mm) {
    const id = Number(mm[1]);
    const action = mm[2];
    if (!action) {
      if (m === 'GET') { const post = DB.getPost(id); return post ? send(res, 200, S.postOut(post)) : send(res, 404, { error: 'Post non trovato' }); }
      if (m === 'PUT') return send(res, 200, S.postOut(S.editPost(id, await readJson(req))));
      if (m === 'DELETE') { DB.deletePost(id); return send(res, 200, { ok: true }); }
    }
    if (m === 'POST' && action === 'publish') return send(res, 200, S.postOut(await S.publishPost(id)));
    if (m === 'POST' && action === 'duplicate') return send(res, 201, S.postOut(S.duplicatePost(id)));
    if (m === 'POST' && action === 'metrics') return send(res, 200, S.postOut(await S.refreshMetrics(id)));
  }

  if (p === '/api/media') {
    if (m === 'GET') return send(res, 200, DB.listMedia(1000).map(S.mediaOut));
    if (m === 'POST') {
      const name = decodeURIComponent(req.headers['x-filename'] || '');
      const media = await S.saveUploadStream(req, name, (req.headers['content-type'] || '').split(';')[0]);
      return send(res, 201, media);
    }
  }
  mm = p.match(/^\/api\/media\/([a-f0-9]+)$/);
  if (mm && m === 'DELETE') { S.removeMedia(mm[1]); return send(res, 200, { ok: true }); }

  if (p === '/api/logs' && m === 'GET') return send(res, 200, DB.listLogs(200));

  // ---- statistiche ----
  if (p === '/api/stats' && m === 'GET') {
    const data = E.statsData(Math.min(365, Number(url.searchParams.get('days') || 30)));
    for (const x of data.posts) x.cover = x.cover ? S.mediaOut(DB.getMedia(x.cover)) : null;
    return send(res, 200, data);
  }
  // ---- Radar LinkedIn ----
  if (p === '/api/li/compose' && m === 'POST') return send(res, 200, await LIR.compose(await readJson(req)));
  if (p === '/api/li/config') {
    if (m === 'GET') return send(res, 200, { ...LIR.config(), searches: LIR.searches(), defaults: { categories: LIR.DEFAULT_CATEGORIES, rules: LIR.DEFAULT_RULES, style: LIR.DEFAULT_COMMENT_STYLE } });
    if (m === 'PUT') return send(res, 200, LIR.saveConfig(await readJson(req)));
  }
  if (p === '/api/li/searches' && m === 'GET') return send(res, 200, LIR.searches());
  if (p === '/api/li/candidates' && m === 'POST') { const b = await readJson(req, 5 * 1024 * 1024); return send(res, 200, await LIR.addCandidates(b.posts || [])); }
  if (p === '/api/li/targets' && m === 'GET') return send(res, 200, { targets: LIR.listTargets({ status: url.searchParams.get('status') || undefined, days: Number(url.searchParams.get('days') || 3) }), stats: LIR.stats() });
  if (p === '/api/li/next' && m === 'GET') return send(res, 200, LIR.nextInQueue());
  if (p === '/api/li/need-followers' && m === 'GET') return send(res, 200, LIR.needFollowers());
  if (p === '/api/li/followers' && m === 'POST') { const b = await readJson(req); return send(res, 200, LIR.setFollowers(b.list || [])); }
  if (p === '/api/li/draft-pending' && m === 'POST') { await LIR.draftPending(); return send(res, 200, LIR.stats()); }
  mm = p.match(/^\/api\/li\/targets\/(\d+)(?:\/(queue|skip|restore|regenerate|report))?$/);
  if (mm) {
    const id = Number(mm[1]); const act = mm[2];
    if (!act && m === 'PUT') return send(res, 200, LIR.update(id, await readJson(req)));
    if (act === 'queue') return send(res, 200, LIR.setStatus(id, 'queued'));
    if (act === 'skip') return send(res, 200, LIR.setStatus(id, 'skipped'));
    if (act === 'restore') return send(res, 200, LIR.setStatus(id, 'ready'));
    if (act === 'regenerate') { const b = await readJson(req).catch(() => ({})); return send(res, 200, await LIR.draftOne(id, b?.tone)); }
    if (act === 'report') return send(res, 200, LIR.report(id, await readJson(req)));
  }

  if (p === '/api/ai/test' && m === 'POST') return send(res, 200, await AI.testKey(S.mediaUrl));
  if (p === '/api/ai/defaults' && m === 'GET') return send(res, 200, { model: AI.DEFAULT_MODEL, tone: AI.DEFAULT_TONE });
  if (p === '/api/stats/refresh' && m === 'POST') { const r = await E.tick({ force: true }); r.followers = await E.snapshotFollowers(); r.youtube = await YT.tick({ force: true }).catch((e) => e.message); return send(res, 200, r); }
  if (p === '/api/followers' && m === 'POST') {
    const b = await readJson(req);
    if (!['linkedin', 'instagram', 'threads', 'youtube', 'tiktok'].includes(b.channel) || !(Number(b.count) >= 0)) throw new HttpError(400, 'Dati follower non validi');
    E.saveFollowers(b.channel, Number(b.count), b.date || undefined, true);
    return send(res, 200, { ok: true });
  }

  // ---- commenti ----
  if (p === '/api/comments' && m === 'GET') {
    const list = E.listComments({ status: url.searchParams.get('status') || undefined, channel: url.searchParams.get('channel') || undefined });
    const posts = {};
    for (const c of list) {
      if (c.post_id && !(c.post_id in posts)) {
        const po = DB.getPost(c.post_id);
        const mid = po && (po.channels.instagram.media[0] || po.channels.threads.media[0] || po.channels.linkedin.media[0]);
        posts[c.post_id] = po ? { id: po.id, title: po.title, cover: mid ? S.mediaOut(DB.getMedia(mid)) : null, urls: { instagram: po.results?.instagram?.url, threads: po.results?.threads?.url } } : null;
      }
    }
    return send(res, 200, { comments: list, posts, counts: E.commentCounts() });
  }
  if (p === '/api/comments/sync' && m === 'POST') return send(res, 200, await E.tick({ force: true }));
  mm = p.match(/^\/api\/comments\/([^/]+)\/(reply|hide|status|draft)$/);
  if (mm && (m === 'POST' || m === 'PUT')) {
    const id = decodeURIComponent(mm[1]);
    const b = await readJson(req);
    if (mm[2] === 'reply') return send(res, 200, await E.reply(id, b.text));
    if (mm[2] === 'hide') return send(res, 200, await E.hide(id, b.hidden !== false));
    if (mm[2] === 'status') return send(res, 200, E.setStatus(id, b.status));
    if (mm[2] === 'draft') return send(res, 200, E.saveDraft(id, b.draft, b.note));
  }

  return send(res, 404, { error: 'Endpoint non trovato' });
}

const server = http.createServer(async (req, res) => {
  try {
    await route(req, res);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) send(res, status, { error: e.message });
    else res.end();
  }
});
server.requestTimeout = 0;
server.listen(PORT, () => console.log(`FF Social in ascolto su :${PORT} — ${S.BASE_URL}`));

// ---------- scheduler ----------
async function tick() {
  try {
    const due = DB.claimDuePosts(nowIso());
    for (const id of due) {
      DB.log(id, null, 'info', 'Orario raggiunto: pubblico');
      await S.publishPost(id);
    }
  } catch (e) { console.error('scheduler', e); }
}
setInterval(tick, 30000);
setTimeout(tick, 3000);

// post rimasti "in pubblicazione" dopo un riavvio -> tornano programmati
for (const p of DB.listPosts({ status: 'publishing' })) DB.updatePost(p.id, { status: 'scheduled' });

// rinnovo token Instagram (ogni 6 ore)
async function refreshTokens() {
  try { await IG.refreshIfNeeded(20); } catch (e) { DB.log(null, 'instagram', 'error', `Rinnovo token fallito: ${e.message}`); }
  try { await TH.refreshIfNeeded(20); } catch (e) { DB.log(null, 'threads', 'error', `Rinnovo token fallito: ${e.message}`); }
}
setInterval(refreshTokens, 6 * 3600000);

// statistiche + commenti (scaglioni: 1h / 3h / 6h / 24h) — controllo ogni 5 minuti
async function engageTick() {
  try { const r = await E.tick(); if (r.errors?.length) console.warn('engage', r.errors.slice(0, 5)); } catch (e) { console.error('engage', e); }
}
setInterval(engageTick, 5 * 60000);

// follower: una foto al giorno (aggiornata ogni 6 ore)
const followersTick = () => E.snapshotFollowers().catch((e) => console.error('followers', e));
setInterval(followersTick, 6 * 3600000);
setTimeout(followersTick, 30000);
const ytTick = () => YT.tick().catch((e) => console.error('youtube', e.message));
setInterval(ytTick, 3600000);
setTimeout(ytTick, 45000);
setTimeout(engageTick, 20000);
setTimeout(refreshTokens, 10000);
