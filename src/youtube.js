// YouTube: solo lettura (statistiche e analytics dei video caricati a mano in YouTube Studio).
// Niente caricamenti via API: i video caricati da un progetto non verificato resterebbero privati.
import { db, getSetting, setSetting, getToken, saveToken, log } from './db.js';
import { nowIso } from './util.js';

const ymdRome = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(d);

export const YT_SCOPES = 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly';
const DATA = 'https://www.googleapis.com/youtube/v3';
const ANALYTICS = 'https://youtubeanalytics.googleapis.com/v2/reports';

db.exec(`CREATE TABLE IF NOT EXISTS yt_videos (
  id TEXT PRIMARY KEY,
  title TEXT,
  description TEXT,
  thumb TEXT,
  privacy TEXT,
  publish_at TEXT,
  published_at TEXT,
  duration_s INTEGER,
  is_short INTEGER,
  views INTEGER, likes INTEGER, comments INTEGER,
  analytics TEXT,
  analytics_at TEXT,
  updated_at TEXT
)`);

export function redirectUri(base) { return `${base}/oauth/youtube/callback`; }

export function authUrl(base, state) {
  const id = getSetting('youtube_client_id');
  if (!id || !getSetting('youtube_client_secret')) throw new Error('Inserisci prima Client ID e Client Secret di Google nelle Connessioni.');
  const p = new URLSearchParams({
    client_id: id, redirect_uri: redirectUri(base), response_type: 'code', scope: YT_SCOPES,
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function tokenRequest(params) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: getSetting('youtube_client_id'), client_secret: getSetting('youtube_client_secret'), ...params }),
  });
  const b = await res.json().catch(() => ({}));
  if (!res.ok || !b.access_token) throw new Error(b.error_description || b.error || `Errore token Google (${res.status})`);
  return b;
}

export async function handleCallback(base, code) {
  const b = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(base) });
  if (b.refresh_token) setSetting('youtube_refresh_token', b.refresh_token);
  if (!getSetting('youtube_refresh_token')) throw new Error('Google non ha restituito il token di rinnovo: scollega l\'app dal tuo account Google e riprova.');
  saveToken('youtube', { access_token: b.access_token, expires_at: new Date(Date.now() + (b.expires_in || 3600) * 1000).toISOString() });
  const ch = await get('/channels', { part: 'snippet,statistics,contentDetails', mine: 'true' });
  const c = ch.items?.[0];
  if (!c) throw new Error('Nessun canale YouTube su questo account Google.');
  setSetting('youtube_uploads', c.contentDetails?.relatedPlaylists?.uploads || '');
  saveToken('youtube', {
    access_token: b.access_token, expires_at: new Date(Date.now() + (b.expires_in || 3600) * 1000).toISOString(),
    account_id: c.id, account_name: c.snippet?.title, account_picture: c.snippet?.thumbnails?.default?.url || null,
  });
  return c;
}

async function accessToken() {
  const t = getToken('youtube');
  if (!t) throw new Error('YouTube non collegato.');
  if (t.expires_at && new Date(t.expires_at).getTime() - Date.now() > 90000) return t.access_token;
  const rt = getSetting('youtube_refresh_token');
  if (!rt) throw new Error('YouTube: collegamento da rifare.');
  const b = await tokenRequest({ grant_type: 'refresh_token', refresh_token: rt });
  saveToken('youtube', { access_token: b.access_token, expires_at: new Date(Date.now() + (b.expires_in || 3600) * 1000).toISOString() });
  return b.access_token;
}

async function get(path, params, base = DATA) {
  const tok = await accessToken();
  const res = await fetch(`${base}${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${tok}` } });
  const b = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(b.error?.message || `Errore YouTube (${res.status})`);
  return b;
}

export function status() {
  const t = getToken('youtube');
  return {
    configured: !!(getSetting('youtube_client_id') && getSetting('youtube_client_secret')),
    connected: !!t && !!getSetting('youtube_refresh_token'),
    account: t?.account_name || null,
    picture: t?.account_picture || null,
    expires_at: null,
    expired: false,
    note: 'Solo statistiche: i video li carichi e li programmi in YouTube Studio. Il collegamento si rinnova da solo.',
  };
}

export function disconnect() { setSetting('youtube_refresh_token', ''); }

export async function followers() {
  const ch = await get('/channels', { part: 'statistics', mine: 'true' });
  const n = Number(ch.items?.[0]?.statistics?.subscriberCount);
  return Number.isFinite(n) ? n : null;
}

const secs = (iso) => { const m = String(iso || '').match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); if (!m) return null; return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0); };

/** Elenco dei video del canale (anche privati e programmati) con i numeri base. */
export async function syncVideos(maxPages = 4) {
  let uploads = getSetting('youtube_uploads');
  if (!uploads) {
    const ch = await get('/channels', { part: 'contentDetails', mine: 'true' });
    uploads = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (uploads) setSetting('youtube_uploads', uploads);
  }
  if (!uploads) throw new Error('Playlist dei caricamenti non trovata');
  const ids = [];
  let pageToken = '';
  for (let i = 0; i < maxPages; i++) {
    const r = await get('/playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: '50', ...(pageToken ? { pageToken } : {}) });
    ids.push(...(r.items || []).map((x) => x.contentDetails.videoId));
    if (!r.nextPageToken) break;
    pageToken = r.nextPageToken;
  }
  const up = db.prepare(`INSERT INTO yt_videos (id, title, description, thumb, privacy, publish_at, published_at, duration_s, is_short, views, likes, comments, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, description=excluded.description, thumb=excluded.thumb, privacy=excluded.privacy,
    publish_at=excluded.publish_at, published_at=excluded.published_at, duration_s=excluded.duration_s, is_short=excluded.is_short, views=excluded.views, likes=excluded.likes, comments=excluded.comments, updated_at=excluded.updated_at`);
  for (let i = 0; i < ids.length; i += 50) {
    const r = await get('/videos', { part: 'snippet,status,contentDetails,statistics', id: ids.slice(i, i + 50).join(',') });
    for (const v of r.items || []) {
      const d = secs(v.contentDetails?.duration);
      const st = v.statistics || {};
      // la data "vera" di uscita: per i programmati è publishAt; per i pubblicati publishedAt
      const pubAt = v.status?.privacyStatus === 'public' ? v.snippet?.publishedAt : (v.status?.publishAt || null);
      up.run(v.id, v.snippet?.title || '', v.snippet?.description || '', v.snippet?.thumbnails?.medium?.url || v.snippet?.thumbnails?.default?.url || null,
        v.status?.privacyStatus || null, v.status?.publishAt || null, pubAt, d, d != null && d <= 180 ? 1 : 0,
        Number(st.viewCount) || 0, Number(st.likeCount) || 0, Number(st.commentCount) || 0, nowIso());
    }
  }
  return ids.length;
}

/** Analytics di un video: tenuta, iscritti, quota di spettatori non iscritti. */
async function videoAnalytics(id, from) {
  const base = { ids: 'channel==MINE', startDate: from, endDate: ymdRome(new Date()), filters: `video==${id}` };
  const tot = await get('', { ...base, metrics: 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost,likes,comments,shares' }, ANALYTICS);
  const out = {};
  const h = (tot.columnHeaders || []).map((c) => c.name);
  const row = tot.rows?.[0] || [];
  h.forEach((n, i) => { out[n] = row[i] ?? 0; });
  try {
    const sub = await get('', { ...base, metrics: 'views', dimensions: 'subscribedStatus' }, ANALYTICS);
    for (const [k, v] of sub.rows || []) {
      if (k === 'SUBSCRIBED') out.views_subscribed = v;
      if (k === 'UNSUBSCRIBED') out.views_unsubscribed = v;
    }
  } catch { /* dato non disponibile */ }
  const s = (out.views_subscribed || 0) + (out.views_unsubscribed || 0);
  out.unsub_pct = s ? Math.round((out.views_unsubscribed || 0) / s * 1000) / 10 : null;
  return out;
}

/**
 * Aggiorna i dati. Lista e numeri base ogni volta; analytics a scaglioni
 * (ogni 3 ore nei primi 3 giorni, poi una volta al giorno fino a 60 giorni).
 * Gli analytics di YouTube arrivano con 1-2 giorni di ritardo: i numeri base no.
 */
export async function tick({ force = false } = {}) {
  if (!status().connected) return { skipped: 'non collegato' };
  const n = await syncVideos();
  const H = 3600000;
  const vids = db.prepare("SELECT * FROM yt_videos WHERE privacy = 'public' AND published_at IS NOT NULL").all();
  let done = 0;
  for (const v of vids) {
    const age = Date.now() - new Date(v.published_at).getTime();
    if (age > 60 * 24 * H && v.analytics_at && !force) continue;
    const every = age < 3 * 24 * H ? 3 * H : 24 * H;
    if (!force && v.analytics_at && Date.now() - new Date(v.analytics_at).getTime() < every) continue;
    try {
      const a = await videoAnalytics(v.id, ymdRome(new Date(new Date(v.published_at).getTime() - 86400000)));
      db.prepare('UPDATE yt_videos SET analytics = ?, analytics_at = ? WHERE id = ?').run(JSON.stringify(a), nowIso(), v.id);
      done++;
    } catch (e) { log(null, 'youtube', 'error', `Analytics ${v.title}: ${e.message}`); }
  }
  return { videos: n, analytics: done };
}

export function listVideos(days = 90) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  return db.prepare('SELECT * FROM yt_videos WHERE published_at >= ? OR (privacy != ? AND published_at IS NOT NULL) ORDER BY published_at DESC').all(since, 'public')
    .map((v) => ({ ...v, analytics: v.analytics ? JSON.parse(v.analytics) : null }));
}
