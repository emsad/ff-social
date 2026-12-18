// Statistiche automatiche a scaglioni + commenti (Instagram e Threads)
import * as DB from './db.js';
import * as IG from './instagram.js';
import * as TH from './threads.js';
import { nowIso, HttpError } from './util.js';
import * as AI from './ai.js';

const { db } = DB;
const H = 3600000;
import * as YT from './youtube.js';
const API = { instagram: IG, threads: TH, youtube: YT };
export const ENGAGE_CHANNELS = ['instagram', 'threads'];

/** Intervallo di aggiornamento in base all'età del post (decisione di Fabio 01/12). */
export function intervalFor(ageMs) {
  if (ageMs < 8 * H) return 1 * H;
  if (ageMs < 24 * H) return 3 * H;
  if (ageMs < 72 * H) return 6 * H;
  return 24 * H;
}
const MAX_AGE = 60 * 24 * H; // dopo 60 giorni si smette

function due(p, ch) {
  const r = p.results?.[ch];
  if (r?.status !== 'published' || !r.id || !r.at) return false;
  const age = Date.now() - new Date(r.at).getTime();
  if (age > MAX_AGE) return false;
  const last = p.metrics?.[ch]?.updated_at;
  if (!last) return true;
  return Date.now() - new Date(last).getTime() >= intervalFor(age) - 2 * 60000;
}

// ---------- commenti: DB ----------
const J = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

function upsertComment(c) {
  const now = nowIso();
  const cur = db.prepare('SELECT * FROM comments WHERE id = ?').get(c.id);
  if (cur) {
    db.prepare('UPDATE comments SET text=?, like_count=?, hidden=?, updated_at=? WHERE id=?')
      .run(c.text || '', c.like_count || 0, c.hidden ? 1 : 0, now, c.id);
    return false;
  }
  const status = c.is_own ? 'own' : c.hidden ? 'hidden' : 'new';
  db.prepare(`INSERT INTO comments(id, channel, post_id, media_id, parent_id, username, text, timestamp, like_count, hidden, is_own, status, first_seen, updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    c.id, c.channel, c.post_id, c.media_id, c.parent_id || null, c.username || '', c.text || '', c.timestamp || now,
    c.like_count || 0, c.hidden ? 1 : 0, c.is_own ? 1 : 0, status, now, now,
  );
  return true;
}

export function getComment(id) {
  return db.prepare('SELECT * FROM comments WHERE id = ?').get(id) || null;
}

export function listComments({ status, channel, post_id, limit = 300 } = {}) {
  const where = ['is_own = 0'];
  const args = [];
  if (status === 'todo') where.push("status IN ('new','draft')");
  else if (status) { where.push('status = ?'); args.push(status); }
  if (channel) { where.push('channel = ?'); args.push(channel); }
  if (post_id) { where.push('post_id = ?'); args.push(Number(post_id)); }
  const rows = db.prepare(`SELECT * FROM comments WHERE ${where.join(' AND ')} ORDER BY timestamp DESC LIMIT ?`).all(...args, limit);
  return rows.map((r) => ({ ...r, hidden: !!r.hidden, is_own: !!r.is_own }));
}

export function commentCounts() {
  const r = db.prepare(`SELECT status, COUNT(*) n FROM comments WHERE is_own = 0 GROUP BY status`).all();
  const o = { new: 0, draft: 0, replied: 0, hidden: 0, ignored: 0 };
  for (const x of r) o[x.status] = x.n;
  o.todo = o.new + o.draft;
  return o;
}

async function syncCommentsFor(p, ch) {
  const r = p.results[ch];
  const { comments, me } = await API[ch].listComments(r.id);
  let added = 0;
  for (const c of comments) {
    const own = c.own || (me && c.username === me);
    if (upsertComment({ ...c, channel: ch, post_id: p.id, media_id: r.id, is_own: own })) added++;
    // se ho già risposto (risposta mia sotto un commento) segno il commento come risposto
    if (own && c.parent_id) {
      db.prepare("UPDATE comments SET status='replied' WHERE id=? AND status IN ('new','draft')").run(c.parent_id);
    }
  }
  return added;
}

// ---------- ciclo ----------
let running = false;
export async function tick({ force = false, postId = null } = {}) {
  if (running) return { skipped: true };
  running = true;
  const summary = { metrics: 0, newComments: 0, errors: [] };
  try {
    const posts = DB.listPosts({}).filter((p) => ['published', 'partial'].includes(p.status) && (!postId || p.id === postId));
    for (const p of posts) {
      let metrics = null;
      for (const ch of ENGAGE_CHANNELS) {
        if (!force && !due(p, ch)) continue;
        if (p.results?.[ch]?.status !== 'published') continue;
        try {
          const m = await API[ch].metrics(p.results[ch].id);
          metrics = { ...(metrics || p.metrics), [ch]: m };
          db.prepare('INSERT INTO metrics_history(post_id, channel, data, created_at) VALUES(?,?,?,?)').run(p.id, ch, JSON.stringify(m), nowIso());
          summary.metrics++;
        } catch (e) {
          summary.errors.push(`#${p.id} ${ch} metriche: ${e.message}`);
          metrics = { ...(metrics || p.metrics), [ch]: { ...(p.metrics?.[ch] || {}), error: e.message, updated_at: nowIso() } };
        }
        try { summary.newComments += await syncCommentsFor(p, ch); } catch (e) { summary.errors.push(`#${p.id} ${ch} commenti: ${e.message}`); }
      }
      if (metrics) {
        DB.updatePost(p.id, { metrics });
      }
    }
    if (summary.newComments) DB.log(null, null, 'info', `${summary.newComments} nuovi commenti`);
    try { summary.ai = await AI.triage((id) => hide(id, true), 25, (m) => `${(process.env.BASE_URL || '').replace(/\/$/, '')}/m/${m.id}.${m.ext}`); } catch (e) { summary.errors.push(`AI: ${e.message}`); }
  } finally {
    running = false;
  }
  return summary;
}

// ---------- follower (snapshot giornaliero) ----------
const ymdRome = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(d);
export function saveFollowers(channel, count, date = ymdRome(), manual = false) {
  db.prepare(`INSERT INTO followers(date, channel, count, manual, updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(date, channel) DO UPDATE SET count=excluded.count, manual=excluded.manual, updated_at=excluded.updated_at`)
    .run(date, channel, Math.round(count), manual ? 1 : 0, nowIso());
}
export async function snapshotFollowers() {
  const out = {};
  for (const ch of [...ENGAGE_CHANNELS, 'youtube']) {
    try {
      if (!DB.getToken(ch)) continue;
      if (ch === 'youtube' && !YT.status().connected) continue;
      const n = await API[ch].followers();
      if (n != null) { saveFollowers(ch, n); out[ch] = n; }
    } catch (e) { out[ch] = `errore: ${e.message}`; }
  }
  out.reach_split = await snapshotReachSplit().catch((e) => e.message);
  return out;
}
/** Instagram: raggiunti follower / non follower per giorno (ieri e oggi). */
export async function snapshotReachSplit() {
  if (!DB.getToken('instagram')) return null;
  const out = {};
  for (const back of [1, 0]) {
    const day = ymdRome(new Date(Date.now() - back * 86400000));
    const start = new Date(`${day}T00:00:00+01:00`).getTime() / 1000;
    const end = Math.min(start + 86400, Math.floor(Date.now() / 1000) - 60);
    try {
      const s = await IG.reachSplit(start, end);
      if (s.reach_followers != null || s.reach_non_followers != null) {
        db.prepare('INSERT INTO reach_split (date, channel, followers, non_followers, updated_at) VALUES (?,?,?,?,?) ON CONFLICT(date, channel) DO UPDATE SET followers=excluded.followers, non_followers=excluded.non_followers, updated_at=excluded.updated_at')
          .run(day, 'instagram', s.reach_followers ?? 0, s.reach_non_followers ?? 0, nowIso());
      }
      out[day] = s;
    } catch (e) { out[day] = `errore: ${e.message}`; }
  }
  return out;
}
export function listReachSplit(days = 90) {
  const since = ymdRome(new Date(Date.now() - days * 86400000));
  return db.prepare('SELECT date, channel, followers, non_followers FROM reach_split WHERE date >= ? ORDER BY date').all(since);
}
export function listFollowers(days = 90) {
  const since = ymdRome(new Date(Date.now() - days * 86400000));
  return db.prepare('SELECT date, channel, count, manual FROM followers WHERE date >= ? ORDER BY date').all(since);
}

// ---------- azioni sui commenti ----------
function must(id) {
  const c = getComment(id);
  if (!c) throw new HttpError(404, 'Commento non trovato');
  return c;
}

export function saveDraft(id, draft, note) {
  must(id);
  db.prepare("UPDATE comments SET draft=?, draft_note=?, status=CASE WHEN status IN ('new','draft') THEN 'draft' ELSE status END, updated_at=? WHERE id=?")
    .run(draft || '', note || null, nowIso(), id);
  return getComment(id);
}

export async function reply(id, text) {
  const c = must(id);
  const body = String(text || c.draft || '').trim();
  if (!body) throw new HttpError(400, 'Testo della risposta vuoto');
  if (c.channel === 'threads' && body.length > 500) throw new HttpError(400, 'Threads: risposta oltre 500 caratteri');
  if (c.channel === 'instagram' && body.length > 2200) throw new HttpError(400, 'Instagram: risposta troppo lunga');
  const r = await API[c.channel].replyComment(c.id, body);
  db.prepare("UPDATE comments SET status='replied', reply_text=?, reply_id=?, replied_at=?, updated_at=? WHERE id=?")
    .run(body, r.id || null, nowIso(), nowIso(), id);
  DB.log(c.post_id, c.channel, 'success', `Risposta inviata a @${c.username}`);
  return getComment(id);
}

export async function hide(id, hidden = true) {
  const c = must(id);
  await API[c.channel].hideComment(c.id, hidden);
  db.prepare('UPDATE comments SET hidden=?, status=?, updated_at=? WHERE id=?')
    .run(hidden ? 1 : 0, hidden ? 'hidden' : (c.reply_text ? 'replied' : 'new'), nowIso(), id);
  DB.log(c.post_id, c.channel, 'info', `Commento di @${c.username} ${hidden ? 'nascosto' : 'reso visibile'}`);
  return getComment(id);
}

export function setStatus(id, status) {
  must(id);
  if (!['new', 'draft', 'ignored', 'replied'].includes(status)) throw new HttpError(400, 'Stato non valido');
  db.prepare('UPDATE comments SET status=?, updated_at=? WHERE id=?').run(status, nowIso(), id);
  return getComment(id);
}

// ---------- dati per la pagina statistiche ----------
export function statsData(days = 30) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const posts = DB.listPosts({}).filter((p) => ['published', 'partial'].includes(p.status) && (p.published_at || p.scheduled_at) >= since);
  const ids = posts.map((p) => p.id);
  const history = ids.length
    ? db.prepare(`SELECT post_id, channel, data, created_at FROM metrics_history WHERE post_id IN (${ids.map(() => '?').join(',')}) ORDER BY created_at`).all(...ids)
      .map((h) => ({ ...h, data: J(h.data, {}) }))
    : [];
  const comments = ids.length
    ? db.prepare(`SELECT post_id, channel, COUNT(*) n FROM comments WHERE is_own = 0 AND post_id IN (${ids.map(() => '?').join(',')}) GROUP BY post_id, channel`).all(...ids)
    : [];
  return {
    days,
    posts: posts.map((p) => ({
      id: p.id, title: p.title, series: p.series, scheduled_at: p.scheduled_at, published_at: p.published_at,
      channels: Object.fromEntries(['linkedin', 'instagram', 'threads', 'story'].filter((c) => p.channels[c].enabled).map((c) => [c, { url: p.results?.[c]?.url || null, status: p.results?.[c]?.status || null, metrics: p.metrics?.[c] || null }])),
      cover: p.channels.instagram.media[0] || p.channels.threads.media[0] || p.channels.linkedin.media[0] || null,
    })),
    history,
    comments,
    followers: listFollowers(days + 1),
    reach_split: listReachSplit(days + 1),
  };
}
