import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { nowIso } from './util.js';

export const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'ff-social.sqlite'));
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT DEFAULT '',
  series TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  scheduled_at TEXT,
  channels TEXT NOT NULL DEFAULT '{}',
  results TEXT NOT NULL DEFAULT '{}',
  metrics TEXT NOT NULL DEFAULT '{}',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_posts_sched ON posts(scheduled_at);
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  ext TEXT NOT NULL,
  kind TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tokens (
  provider TEXT PRIMARY KEY,
  access_token TEXT NOT NULL,
  expires_at TEXT,
  account_id TEXT,
  account_name TEXT,
  account_picture TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS metrics_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL,
  channel TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mh_post ON metrics_history(post_id, channel, created_at);
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  post_id INTEGER,
  media_id TEXT,
  parent_id TEXT,
  username TEXT,
  text TEXT,
  timestamp TEXT,
  like_count INTEGER DEFAULT 0,
  hidden INTEGER DEFAULT 0,
  is_own INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new',
  draft TEXT,
  draft_note TEXT,
  reply_text TEXT,
  reply_id TEXT,
  replied_at TEXT,
  first_seen TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_comments_status ON comments(status, timestamp);
CREATE TABLE IF NOT EXISTS followers (
  date TEXT NOT NULL,
  channel TEXT NOT NULL,
  count INTEGER NOT NULL,
  manual INTEGER DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (date, channel)
);
CREATE TABLE IF NOT EXISTS reach_split (
  date TEXT NOT NULL,
  channel TEXT NOT NULL,
  followers INTEGER,
  non_followers INTEGER,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (date, channel)
);
CREATE TABLE IF NOT EXISTS logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER,
  channel TEXT,
  level TEXT,
  message TEXT,
  created_at TEXT NOT NULL
);
`);

for (const col of ['slides_text TEXT', 'ai_context TEXT']) {
  try { db.exec(`ALTER TABLE posts ADD COLUMN ${col}`); } catch { /* già presente */ }
}

// ---------- settings ----------
export function getSetting(key, def = '') {
  const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return r ? r.value : def;
}
export function setSetting(key, value) {
  db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, value == null ? '' : String(value));
}

// ---------- logs ----------
export function log(postId, channel, level, message) {
  db.prepare('INSERT INTO logs(post_id, channel, level, message, created_at) VALUES(?,?,?,?,?)')
    .run(postId ?? null, channel ?? null, level, String(message).slice(0, 2000), nowIso());
  const tag = `[${level}]${channel ? `[${channel}]` : ''}${postId ? `[post ${postId}]` : ''}`;
  console.log(tag, message);
}
export function listLogs(limit = 100) {
  return db.prepare('SELECT * FROM logs ORDER BY id DESC LIMIT ?').all(limit);
}

// ---------- tokens ----------
export function getToken(provider) {
  return db.prepare('SELECT * FROM tokens WHERE provider = ?').get(provider) || null;
}
export function saveToken(provider, t) {
  db.prepare(`INSERT INTO tokens(provider, access_token, expires_at, account_id, account_name, account_picture, updated_at)
    VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(provider) DO UPDATE SET access_token=excluded.access_token, expires_at=excluded.expires_at,
      account_id=COALESCE(excluded.account_id, tokens.account_id),
      account_name=COALESCE(excluded.account_name, tokens.account_name),
      account_picture=COALESCE(excluded.account_picture, tokens.account_picture),
      updated_at=excluded.updated_at`)
    .run(provider, t.access_token, t.expires_at ?? null, t.account_id ?? null, t.account_name ?? null, t.account_picture ?? null, nowIso());
}
export function deleteToken(provider) {
  db.prepare('DELETE FROM tokens WHERE provider = ?').run(provider);
}

// ---------- media ----------
export function getMedia(id) {
  return db.prepare('SELECT * FROM media WHERE id = ?').get(id) || null;
}
export function listMedia(limit = 500) {
  return db.prepare('SELECT * FROM media ORDER BY created_at DESC LIMIT ?').all(limit);
}
export function insertMedia(m) {
  db.prepare('INSERT INTO media(id, name, mime, ext, kind, size, created_at) VALUES(?,?,?,?,?,?,?)')
    .run(m.id, m.name, m.mime, m.ext, m.kind, m.size, nowIso());
  return getMedia(m.id);
}
export function deleteMediaRow(id) {
  db.prepare('DELETE FROM media WHERE id = ?').run(id);
}
export function mediaPath(m) {
  return path.join(MEDIA_DIR, `${m.id}.${m.ext}`);
}

// ---------- posts ----------
const J = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

export function rowToPost(r) {
  if (!r) return null;
  return {
    ...r,
    channels: normalizeChannels(J(r.channels, {})),
    results: J(r.results, {}),
    metrics: J(r.metrics, {}),
  };
}

export function normalizeChannels(c = {}) {
  const li = c.linkedin || {};
  const ig = c.instagram || {};
  const th = c.threads || {};
  const st = c.story || {};
  const norm = (x) => ({ enabled: !!x.enabled, text: x.text || '', media: Array.isArray(x.media) ? x.media : [] });
  return { linkedin: norm(li), instagram: norm(ig), threads: norm(th), story: norm(st) };
}

export function getPost(id) {
  return rowToPost(db.prepare('SELECT * FROM posts WHERE id = ?').get(id));
}

export function listPosts({ from, to, status, limit = 1000 } = {}) {
  const where = [];
  const args = [];
  if (from) { where.push('(scheduled_at >= ? OR scheduled_at IS NULL)'); args.push(from); }
  if (to) { where.push('(scheduled_at < ? OR scheduled_at IS NULL)'); args.push(to); }
  if (status) { where.push('status = ?'); args.push(status); }
  const sql = `SELECT * FROM posts ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY scheduled_at IS NULL, scheduled_at ASC, id ASC LIMIT ?`;
  return db.prepare(sql).all(...args, limit).map(rowToPost);
}

export function insertPost(p) {
  const now = nowIso();
  const r = db.prepare(`INSERT INTO posts(title, series, status, scheduled_at, channels, results, metrics, notes, created_at, updated_at, slides_text)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(
    p.title || '', p.series || '', p.status || 'draft', p.scheduled_at || null,
    JSON.stringify(normalizeChannels(p.channels)), '{}', '{}', p.notes || '', now, now, p.slides_text || null,
  );
  return getPost(Number(r.lastInsertRowid));
}

export function updatePost(id, patch) {
  const cur = getPost(id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  db.prepare(`UPDATE posts SET title=?, series=?, status=?, scheduled_at=?, channels=?, results=?, metrics=?, notes=?, updated_at=?, published_at=?, slides_text=?, ai_context=? WHERE id=?`)
    .run(
      next.title || '', next.series || '', next.status, next.scheduled_at || null,
      JSON.stringify(normalizeChannels(next.channels)), JSON.stringify(next.results || {}),
      JSON.stringify(next.metrics || {}), next.notes || '', nowIso(), next.published_at || null,
      next.slides_text || null, 'slides_text' in patch ? null : (next.ai_context || null), id,
    );
  return getPost(id);
}

export function deletePost(id) {
  db.prepare('DELETE FROM posts WHERE id = ?').run(id);
}

export function claimDuePosts(nowIsoStr) {
  const due = db.prepare(`SELECT id FROM posts WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ?`).all(nowIsoStr);
  const claimed = [];
  for (const { id } of due) {
    const r = db.prepare(`UPDATE posts SET status='publishing', updated_at=? WHERE id=? AND status='scheduled'`).run(nowIso(), id);
    if (r.changes) claimed.push(id);
  }
  return claimed;
}
