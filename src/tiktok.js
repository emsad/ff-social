// TikTok: niente API (l'app non è approvata). I video li carica Fabio a mano;
// i numeri li leggo da TikTok Studio nel browser e li salvo qui.
import { db } from './db.js';
import { nowIso, HttpError } from './util.js';

db.exec(`CREATE TABLE IF NOT EXISTS tt_videos (
  id TEXT PRIMARY KEY,
  title TEXT,
  url TEXT,
  published_at TEXT,
  duration_s REAL,
  views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, saves INTEGER,
  avg_watch_s REAL,
  full_watch_pct REAL,
  for_you_pct REAL,
  new_viewers_pct REAL,
  followers_gained INTEGER,
  read_at TEXT,
  history TEXT
)`);

const NUM = ['duration_s', 'views', 'likes', 'comments', 'shares', 'saves', 'avg_watch_s', 'full_watch_pct', 'for_you_pct', 'new_viewers_pct', 'followers_gained'];

/** Salva (o aggiorna) i numeri di uno o più video letti da TikTok Studio. */
export function saveVideos(list) {
  if (!Array.isArray(list) || !list.length) throw new HttpError(400, 'Nessun video da salvare');
  const out = [];
  for (const v of list) {
    const id = String(v.id || '').trim() || (String(v.url || '').match(/video\/(\d+)/) || [])[1];
    if (!id) throw new HttpError(400, `Video senza id: ${v.title || '?'}`);
    const old = db.prepare('SELECT * FROM tt_videos WHERE id = ?').get(id);
    const rec = { id, title: v.title ?? old?.title ?? '', url: v.url ?? old?.url ?? `https://www.tiktok.com/video/${id}`, published_at: v.published_at ?? old?.published_at ?? null };
    for (const k of NUM) rec[k] = v[k] != null && v[k] !== '' ? Number(v[k]) : (old?.[k] ?? null);
    const hist = old?.history ? JSON.parse(old.history) : [];
    hist.push({ at: nowIso(), views: rec.views, likes: rec.likes, full_watch_pct: rec.full_watch_pct, for_you_pct: rec.for_you_pct });
    db.prepare(`INSERT INTO tt_videos (id, title, url, published_at, ${NUM.join(', ')}, read_at, history) VALUES (?,?,?,?,${NUM.map(() => '?').join(',')},?,?)
      ON CONFLICT(id) DO UPDATE SET title=excluded.title, url=excluded.url, published_at=excluded.published_at, ${NUM.map((k) => `${k}=excluded.${k}`).join(', ')}, read_at=excluded.read_at, history=excluded.history`)
      .run(rec.id, rec.title, rec.url, rec.published_at, ...NUM.map((k) => rec[k]), nowIso(), JSON.stringify(hist.slice(-60)));
    out.push(rec.id);
  }
  return { saved: out.length };
}

export function listVideos(days = 90) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  return db.prepare('SELECT * FROM tt_videos WHERE published_at IS NULL OR published_at >= ? ORDER BY published_at DESC').all(since)
    .map((v) => ({ ...v, history: v.history ? JSON.parse(v.history) : [] }));
}
