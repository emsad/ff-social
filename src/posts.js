import fs from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import * as DB from './db.js';
import * as LI from './linkedin.js';
import * as IG from './instagram.js';
import * as TH from './threads.js';
import * as YT from './youtube.js';
import * as E from './engage.js';
import * as LP from './liparse.js';
import { HttpError, rid, nowIso, mimeFromExt, kindFromMime, extFromName, utcToLocal } from './util.js';

export const BASE_URL = (process.env.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
export const MAX_UPLOAD = Number(process.env.MAX_UPLOAD_MB || 500) * 1024 * 1024;

export const mediaUrl = (m) => `${BASE_URL}/m/${m.id}.${m.ext}`;

export function mediaOut(m) {
  return m && { ...m, url: mediaUrl(m) };
}

export const STATUS_LABEL = {
  draft: 'Bozza', scheduled: 'Programmato', publishing: 'In pubblicazione',
  published: 'Pubblicato', partial: 'Pubblicato in parte', failed: 'Errore',
};

export function postOut(p) {
  if (!p) return null;
  const mediaIds = new Set([...p.channels.linkedin.media, ...p.channels.instagram.media, ...p.channels.threads.media, ...p.channels.story.media]);
  const media = {};
  for (const id of mediaIds) { const m = DB.getMedia(id); if (m) media[id] = mediaOut(m); }
  return { ...p, scheduled_local: utcToLocal(p.scheduled_at), status_label: STATUS_LABEL[p.status] || p.status, media };
}

/** Controlli prima di programmare. Ritorna lista di problemi (vuota = ok). */
export function validate(p) {
  const issues = [];
  const { linkedin: li, instagram: ig, threads: th, story: st } = p.channels;
  if (!li.enabled && !ig.enabled && !th.enabled && !st.enabled) issues.push('Nessun canale selezionato.');
  if (st.enabled) {
    const media = st.media.map(DB.getMedia);
    if (!st.media.length) issues.push('Storia: serve almeno un\'immagine o un video.');
    if (media.some((m) => !m)) issues.push('Storia: un media non esiste più.');
    if (media.some((m) => m && m.kind === 'pdf')) issues.push('Storia: niente PDF.');
    if (media.some((m) => m && m.kind === 'image' && m.mime !== 'image/jpeg')) issues.push('Storia: le immagini devono essere JPEG.');
    if (st.media.length > 10) issues.push('Storia: massimo 10 elementi per volta.');
  }
  if (!p.scheduled_at) issues.push('Manca data e ora.');
  if (li.enabled) {
    const media = li.media.map(DB.getMedia);
    if (media.some((m) => !m)) issues.push('LinkedIn: un media non esiste più.');
    if (!li.text.trim() && !li.media.length) issues.push('LinkedIn: testo vuoto.');
    if (li.text.length > 3000) issues.push(`LinkedIn: testo troppo lungo (${li.text.length}/3000).`);
    const k = media.filter(Boolean).map((m) => m.kind);
    if (k.includes('pdf') && k.length > 1) issues.push('LinkedIn: un PDF va pubblicato da solo.');
    if (k.includes('video') && k.length > 1) issues.push('LinkedIn: un video va pubblicato da solo.');
  }
  if (ig.enabled) {
    const media = ig.media.map(DB.getMedia);
    if (!ig.media.length) issues.push('Instagram: serve almeno un\'immagine o un video.');
    if (media.some((m) => !m)) issues.push('Instagram: un media non esiste più.');
    if (media.some((m) => m && m.kind === 'pdf')) issues.push('Instagram: niente PDF, usa le immagini delle slide.');
    if (media.some((m) => m && m.kind === 'image' && m.mime !== 'image/jpeg')) issues.push('Instagram: le immagini devono essere JPEG.');
    if (ig.media.length > 10) issues.push('Instagram: massimo 10 elementi.');
    if (ig.text.length > 2200) issues.push(`Instagram: didascalia troppo lunga (${ig.text.length}/2200).`);
    if ((ig.text.match(/#[\p{L}\p{N}_]+/gu) || []).length > 30) issues.push('Instagram: massimo 30 hashtag.');
  }
  if (th.enabled) {
    const media = th.media.map(DB.getMedia);
    if (!th.text.trim() && !th.media.length) issues.push('Threads: testo vuoto.');
    if (th.text.length > 500) issues.push(`Threads: testo troppo lungo (${th.text.length}/500).`);
    if (media.some((m) => !m)) issues.push('Threads: un media non esiste più.');
    if (media.some((m) => m && m.kind === 'pdf')) issues.push('Threads: niente PDF, usa le immagini.');
    if (th.media.length > 20) issues.push('Threads: massimo 20 elementi.');
  }
  return issues;
}

/** Ripulisce i testi da caratteri "rotti": entità HTML (&#39; &amp; …) e lettere accentate codificate male (Ã¨ → è). */
const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', egrave: 'è', eacute: 'é', agrave: 'à', ograve: 'ò', ugrave: 'ù', igrave: 'ì' };
export function fixText(t) {
  let s = String(t);
  for (let i = 0; i < 2 && /&(#\d+|#x[\da-f]+|[a-z]+);/i.test(s); i++) {
    s = s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
      .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
  }
  if (/Ã[\u0080-¿]|â€/.test(s)) { try { const r = Buffer.from(s, 'latin1').toString('utf8'); if (!r.includes('�')) s = r; } catch { /* lascio com'è */ } }
  return s;
}

function cleanInput(input) {
  const out = {};
  for (const k of ['title', 'series', 'notes', 'scheduled_at', 'slides_text']) if (k in input) out[k] = input[k];
  if ('channels' in input) {
    out.channels = DB.normalizeChannels(input.channels);
    for (const c of Object.values(out.channels)) if (typeof c.text === 'string') c.text = fixText(c.text);
  }
  if ('status' in input) {
    if (!['draft', 'scheduled'].includes(input.status)) throw new HttpError(400, 'Stato ammesso: draft o scheduled');
    out.status = input.status;
  }
  return out;
}

export function createPost(input) {
  const data = { status: 'draft', ...cleanInput(input) };
  const probe = { ...data, channels: DB.normalizeChannels(data.channels) };
  if (data.status === 'scheduled') {
    const issues = validate(probe);
    if (issues.length) throw new HttpError(422, issues.join(' '));
  }
  return DB.insertPost(data);
}

export function editPost(id, input) {
  const cur = DB.getPost(id);
  if (!cur) throw new HttpError(404, 'Post non trovato');
  if (['publishing'].includes(cur.status)) throw new HttpError(409, 'Il post è in pubblicazione proprio ora.');
  const patch = cleanInput(input);
  const next = { ...cur, ...patch };
  if (cur.status === 'published' && !('status' in input)) {
    // modifica di un post già pubblicato: solo metadati
    const meta = { title: next.title, series: next.series, notes: next.notes };
    if ('slides_text' in patch) meta.slides_text = patch.slides_text;
    return DB.updatePost(id, meta);
  }
  if (next.status === 'scheduled') {
    const issues = validate(next);
    if (issues.length) throw new HttpError(422, issues.join(' '));
  }
  return DB.updatePost(id, patch);
}

export function duplicatePost(id) {
  const p = DB.getPost(id);
  if (!p) throw new HttpError(404, 'Post non trovato');
  return DB.insertPost({ title: `${p.title || 'Post'} (copia)`, series: p.series, status: 'draft', scheduled_at: p.scheduled_at, channels: p.channels, notes: p.notes, slides_text: p.slides_text });
}

// ---------- pubblicazione ----------
const running = new Set();

export async function publishPost(id) {
  if (running.has(id)) return DB.getPost(id);
  running.add(id);
  try {
    let p = DB.getPost(id);
    if (!p) throw new HttpError(404, 'Post non trovato');
    DB.updatePost(id, { status: 'publishing' });
    const results = { ...p.results };
    const channels = ['linkedin', 'instagram', 'threads', 'story'].filter((c) => p.channels[c].enabled);
    const PUB = { linkedin: (x) => LI.publish(x), instagram: (x) => IG.publish(x, mediaUrl), threads: (x) => TH.publish(x, mediaUrl), story: (x) => IG.publishStory(x, mediaUrl) };
    for (const c of channels) {
      if (results[c]?.status === 'published') continue;
      try {
        DB.log(id, c, 'info', 'Pubblicazione avviata');
        results[c] = await PUB[c](p);
        DB.log(id, c, 'success', `Pubblicato: ${results[c].url || results[c].id}`);
      } catch (e) {
        results[c] = { status: 'failed', error: e.message, at: nowIso() };
        DB.log(id, c, 'error', e.message);
      }
      DB.updatePost(id, { results });
    }
    const ok = channels.filter((c) => results[c]?.status === 'published').length;
    const status = ok === channels.length ? 'published' : ok > 0 ? 'partial' : 'failed';
    p = DB.updatePost(id, { status, results, published_at: ok ? nowIso() : null });
    return p;
  } finally {
    running.delete(id);
  }
}

export async function refreshMetrics(id) {
  const p = DB.getPost(id);
  if (!p) throw new HttpError(404, 'Post non trovato');
  await E.tick({ force: true, postId: id });
  return DB.getPost(id);
}

// ---------- media ----------
function finalizeMedia(id, name, mime, ext, size) {
  const kind = kindFromMime(mime);
  if (kind === 'other') throw new HttpError(415, 'Formato non supportato (usa JPG, PNG, WEBP, MP4, MOV, PDF).');
  return mediaOut(DB.insertMedia({ id, name, mime, ext, kind, size }));
}

export async function saveUploadStream(stream, name, mimeHeader) {
  const ext = extFromName(name) || ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'application/pdf': 'pdf' })[mimeHeader] || '';
  if (!ext) throw new HttpError(400, 'Impossibile capire il tipo di file: indica un nome con estensione.');
  const mime = mimeFromExt(ext);
  const id = rid(10);
  const file = `${DB.MEDIA_DIR}/${id}.${ext}`;
  let size = 0;
  const limiter = async function* (src) {
    for await (const chunk of src) {
      size += chunk.length;
      if (size > MAX_UPLOAD) throw new HttpError(413, 'File troppo grande');
      yield chunk;
    }
  };
  try {
    await pipeline(stream, limiter, fs.createWriteStream(file));
  } catch (e) {
    fs.rmSync(file, { force: true });
    throw e;
  }
  if (!size) { fs.rmSync(file, { force: true }); throw new HttpError(400, 'File vuoto'); }
  return finalizeMedia(id, name || `${id}.${ext}`, mime, ext, size);
}

export async function saveFromUrl(url, name) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new HttpError(400, `Download fallito (${res.status})`);
  const fromPath = decodeURIComponent(new URL(url).pathname.split('/').pop() || '');
  const fname = name || fromPath || 'file';
  const ctype = (res.headers.get('content-type') || '').split(';')[0];
  const finalName = extFromName(fname) ? fname : `${fname}.${({ 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'application/pdf': 'pdf' })[ctype] || 'bin'}`;
  return saveUploadStream(Readable.fromWeb(res.body), finalName, ctype);
}

export async function saveFromBase64(b64, name) {
  const buf = Buffer.from(String(b64).replace(/^data:[^,]+,/, ''), 'base64');
  return saveUploadStream(Readable.from([buf]), name, '');
}

export function removeMedia(id) {
  const m = DB.getMedia(id);
  if (!m) throw new HttpError(404, 'Media non trovato');
  const used = DB.listPosts({}).filter((p) => p.status !== 'published' && ['linkedin', 'instagram', 'threads', 'story'].some((c) => p.channels[c].media.includes(id)));
  if (used.length) throw new HttpError(409, `Media usato in ${used.length} post non ancora pubblicati (#${used.map((p) => p.id).join(', #')}).`);
  fs.rmSync(DB.mediaPath(m), { force: true });
  DB.deleteMediaRow(id);
}

export function setLinkedinMetrics(id, m) {
  const p = DB.getPost(id);
  if (!p) throw new HttpError(404, 'Post non trovato');
  const num = (v) => (v === '' || v == null ? null : Math.max(0, Math.round(Number(v)) || 0));
  const KEYS = ['impressions', 'reached', 'profile_views', 'followers_gained', 'reactions', 'comments', 'reposts', 'saves', 'sends', 'social_interactions', 'in_network_pct', 'out_network_pct'];
  const prev = p.metrics?.linkedin || {};
  const data = { manual: true, updated_at: nowIso() };
  for (const k of KEYS) { const v = k in m ? num(m[k]) : (prev[k] ?? null); if (v != null) data[k] = v; }
  DB.db.prepare('INSERT INTO metrics_history(post_id, channel, data, created_at) VALUES(?,?,?,?)').run(id, 'linkedin', JSON.stringify(data), nowIso());
  return DB.updatePost(id, { metrics: { ...p.metrics, linkedin: data } });
}

export function importLinkedin(text, postId) {
  const parsed = LP.parseLinkedinAnalytics(text);
  if (!parsed.found) throw new HttpError(400, 'Non trovo numeri: copia tutta la pagina "Analisi dei post" di LinkedIn (Cmd+A, Cmd+C) e incollala qui.');
  let post = postId ? DB.getPost(Number(postId)) : null;
  if (!post) {
    const candidates = DB.listPosts({}).filter((x) => x.results?.linkedin?.status === 'published');
    post = LP.matchPost(text, candidates);
  }
  if (!post) throw new HttpError(404, 'Non riesco a capire a quale post si riferisce: aprilo e incolla dal riquadro LinkedIn del post.');
  const saved = setLinkedinMetrics(post.id, parsed.metrics);
  return { post: postOut(saved), metrics: saved.metrics.linkedin, found: parsed.found };
}

/** Lavoro per l'estensione: post LinkedIn da rileggere (ultimi 30 gg, dati più vecchi di 20 h) + dashboard profilo. */
export function linkedinAutoTodo() {
  const H = 3600000;
  const hist = DB.db.prepare("SELECT post_id, MAX(created_at) last FROM metrics_history WHERE channel='linkedin' GROUP BY post_id").all();
  const last = Object.fromEntries(hist.map((h) => [h.post_id, new Date(h.last).getTime()]));
  const posts = [];
  for (const p of DB.listPosts({})) {
    const r = p.results?.linkedin;
    if (r?.status !== 'published' || !r.at || !r.id) continue;
    const age = Date.now() - new Date(r.at).getTime();
    if (age < 2 * H || age > 30 * 24 * H) continue;
    if (last[p.id] && Date.now() - last[p.id] < 20 * H) continue;
    posts.push({ id: p.id, title: p.title || `Post #${p.id}`, analytics_url: `https://www.linkedin.com/analytics/post-summary/${r.id}/` });
  }
  const prof = JSON.parse(DB.getSetting('li_profile', '{}') || '{}');
  const profile = !prof.at || Date.now() - new Date(prof.at).getTime() > 20 * H;
  return { posts, profile, profile_url: 'https://www.linkedin.com/dashboard/' };
}

export function importLinkedinProfile(text) {
  const n = (label) => { const m = String(text).match(new RegExp(label + '[^\\n]*\\n+(?:\\s*vs[^\\n]*\\n+)?\\s*([\\d.,]+)', 'i')); return m ? Number(m[1].replace(/[.,]/g, '')) : null; };
  const data = { followers: n('Follower totali') ?? n('Total followers'), profile_views_7d: n('Visitatori del profilo') ?? n('Profile viewers'), search_7d: n('Comparse nelle ricerche') ?? n('Search appearances'), impressions_7d: n('Impressioni del post') ?? n('Post impressions'), at: nowIso() };
  if (data.followers == null) throw new HttpError(400, 'Follower non trovati nella dashboard');
  E.saveFollowers('linkedin', data.followers);
  DB.setSetting('li_profile', JSON.stringify(data));
  return data;
}

/** Promemoria: statistiche LinkedIn da aggiornare a 1, 3 e 7 giorni + follower settimanali. */
export function linkedinReminders() {
  const DAY = 86400000;
  const out = [];
  const hist = DB.db.prepare("SELECT post_id, MAX(created_at) last FROM metrics_history WHERE channel='linkedin' GROUP BY post_id").all();
  const last = Object.fromEntries(hist.map((h) => [h.post_id, h.last]));
  for (const p of DB.listPosts({})) {
    const r = p.results?.linkedin;
    if (r?.status !== 'published' || !r.at) continue;
    const pub = new Date(r.at).getTime();
    const age = Date.now() - pub;
    if (age > 30 * DAY) continue;
    const step = [7, 3, 1].find((d) => age >= d * DAY);
    if (!step) continue;
    const l = last[p.id] ? new Date(last[p.id]).getTime() : 0;
    if (l < pub + step * DAY - 6 * 3600000) out.push({ type: 'post', id: p.id, title: p.title || `Post #${p.id}`, day: step, url: r.url });
  }
  const lf = DB.db.prepare("SELECT MAX(date) d FROM followers WHERE channel='linkedin'").get()?.d;
  if (!lf || Date.now() - new Date(lf).getTime() > 7 * DAY) out.push({ type: 'followers', last: lf || null });
  return out;
}

export function connectionStatus() {
  return { linkedin: LI.status(), instagram: IG.status(), threads: TH.status(), youtube: YT.status() };
}
