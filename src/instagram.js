import { getSetting, getToken, saveToken, getMedia, log } from './db.js';
import { sleep, nowIso } from './util.js';

const GRAPH = 'https://graph.instagram.com';
export const IG_SCOPES = [
  'instagram_business_basic',
  'instagram_business_content_publish',
  'instagram_business_manage_insights',
  'instagram_business_manage_comments',
].join(',');

function v() {
  return getSetting('instagram_version', '') || process.env.INSTAGRAM_VERSION || 'v23.0';
}

export function redirectUri(base) {
  return `${base}/oauth/instagram/callback`;
}

export function authUrl(base, state) {
  const appId = getSetting('instagram_app_id');
  if (!appId || !getSetting('instagram_app_secret')) throw new Error('Inserisci prima ID app e chiave segreta Instagram nelle Connessioni.');
  const p = new URLSearchParams({
    enable_fb_login: '0', force_authentication: '1', client_id: appId,
    redirect_uri: redirectUri(base), response_type: 'code', scope: IG_SCOPES, state,
  });
  return `https://www.instagram.com/oauth/authorize?${p}`;
}

async function getJson(url) {
  const res = await fetch(url);
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(`Instagram: ${json.error?.message || json.error_message || res.statusText}`);
  return json;
}

export async function handleCallback(base, rawCode) {
  const code = String(rawCode).replace(/#_$/, '');
  const res = await fetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: getSetting('instagram_app_id'), client_secret: getSetting('instagram_app_secret'),
      grant_type: 'authorization_code', redirect_uri: redirectUri(base), code,
    }),
  });
  let body = await res.json().catch(() => ({}));
  if (Array.isArray(body.data)) body = body.data[0] || {};
  if (!res.ok || !body.access_token) throw new Error(`Instagram: ${body.error_message || body.error?.message || 'scambio codice fallito'}`);

  const long = await getJson(`${GRAPH}/access_token?${new URLSearchParams({
    grant_type: 'ig_exchange_token', client_secret: getSetting('instagram_app_secret'), access_token: body.access_token,
  })}`);
  const me = await getJson(`${GRAPH}/${v()}/me?${new URLSearchParams({
    fields: 'user_id,username,profile_picture_url', access_token: long.access_token,
  })}`);
  saveToken('instagram', {
    access_token: long.access_token,
    expires_at: new Date(Date.now() + (long.expires_in || 5184000) * 1000).toISOString(),
    account_id: String(me.user_id || me.id || body.user_id),
    account_name: me.username ? `@${me.username}` : null,
    account_picture: me.profile_picture_url || null,
  });
  return me;
}

/** Rinnova il token se scade entro `days` giorni (Instagram lo permette, LinkedIn no). */
export async function refreshIfNeeded(days = 20) {
  const t = getToken('instagram');
  if (!t?.expires_at) return false;
  const left = new Date(t.expires_at) - Date.now();
  if (left <= 0 || left > days * 86400000) return false;
  const j = await getJson(`${GRAPH}/refresh_access_token?${new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: t.access_token })}`);
  saveToken('instagram', { access_token: j.access_token, expires_at: new Date(Date.now() + (j.expires_in || 5184000) * 1000).toISOString() });
  log(null, 'instagram', 'info', 'Token Instagram rinnovato automaticamente');
  return true;
}

function tokenOrThrow() {
  const t = getToken('instagram');
  if (!t) throw new Error('Instagram non collegato.');
  if (t.expires_at && new Date(t.expires_at) <= new Date()) throw new Error('Token Instagram scaduto: ricollega l\'account.');
  return t;
}

async function post(path, params, token) {
  const res = await fetch(`${GRAPH}/${v()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, access_token: token }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(`Instagram: ${json.error?.error_user_msg || json.error?.message || res.statusText}`);
  return json;
}

async function get(path, params, token) {
  return getJson(`${GRAPH}/${v()}${path}?${new URLSearchParams({ ...params, access_token: token })}`);
}

async function waitReady(id, token, video) {
  const attempts = video ? 60 : 20;
  for (let i = 0; i < attempts; i++) {
    const j = await get(`/${id}`, { fields: 'status_code,status' }, token);
    if (j.status_code === 'FINISHED') return;
    if (j.status_code === 'ERROR' || j.status_code === 'EXPIRED') throw new Error(`Instagram: elaborazione media fallita (${j.status || j.status_code})`);
    await sleep(video ? 5000 : 2000);
  }
  throw new Error('Instagram: media ancora in elaborazione dopo il timeout');
}

export async function publish(post_, mediaUrl) {
  const t = tokenOrThrow();
  const ch = post_.channels.instagram;
  const media = ch.media.map(getMedia).filter(Boolean);
  if (!media.length) throw new Error('Instagram richiede almeno un\'immagine o un video.');
  if (media.length !== ch.media.length) throw new Error('Alcuni media Instagram non esistono più nella libreria.');
  if (media.some((m) => m.kind === 'pdf')) throw new Error('Instagram non accetta PDF: usa le immagini delle slide.');
  if (media.some((m) => m.kind === 'image' && m.mime !== 'image/jpeg')) throw new Error('Instagram accetta solo immagini JPEG.');
  if (media.length > 10) throw new Error('Instagram: massimo 10 elementi in un carosello.');
  const uid = t.account_id;
  const caption = ch.text || '';
  let creationId;

  if (media.length === 1) {
    const m = media[0];
    const params = m.kind === 'video'
      ? { media_type: 'REELS', video_url: mediaUrl(m), caption, share_to_feed: 'true' }
      : { image_url: mediaUrl(m), caption };
    const c = await post(`/${uid}/media`, params, t.access_token);
    await waitReady(c.id, t.access_token, m.kind === 'video');
    creationId = c.id;
  } else {
    const children = [];
    for (const m of media) {
      const params = m.kind === 'video'
        ? { media_type: 'VIDEO', video_url: mediaUrl(m), is_carousel_item: 'true' }
        : { image_url: mediaUrl(m), is_carousel_item: 'true' };
      const c = await post(`/${uid}/media`, params, t.access_token);
      await waitReady(c.id, t.access_token, m.kind === 'video');
      children.push(c.id);
    }
    log(post_.id, 'instagram', 'info', `Carosello: ${children.length} elementi pronti`);
    const c = await post(`/${uid}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption }, t.access_token);
    await waitReady(c.id, t.access_token, false);
    creationId = c.id;
  }

  const pub = await post(`/${uid}/media_publish`, { creation_id: creationId }, t.access_token);
  let url = null;
  try { url = (await get(`/${pub.id}`, { fields: 'permalink' }, t.access_token)).permalink; } catch { /* non bloccante */ }
  return { status: 'published', id: pub.id, url, at: nowIso() };
}

function splitOf(j) {
  const res = j.data?.[0]?.total_value?.breakdowns?.[0]?.results || [];
  const o = {};
  for (const r of res) {
    const k = String(r.dimension_values?.[0] || '').toUpperCase();
    if (k === 'FOLLOWER') o.reach_followers = r.value;
    if (k === 'NON_FOLLOWER') o.reach_non_followers = r.value;
  }
  return o;
}
/** Account: persone raggiunte in un giorno, divise tra follower e non follower. */
export async function reachSplit(sinceSec, untilSec) {
  const t = tokenOrThrow();
  const j = await get(`/${t.account_id}/insights`, { metric: 'reach', period: 'day', breakdown: 'follow_type', metric_type: 'total_value', since: String(sinceSec), until: String(untilSec) }, t.access_token);
  return splitOf(j);
}

export async function metrics(mediaId) {
  const t = tokenOrThrow();
  const sets = ['views,reach,likes,comments,shares,saved,total_interactions', 'reach,likes,comments,shares,saved', 'likes,comments'];
  let lastErr;
  for (const metric of sets) {
    try {
      const j = await get(`/${mediaId}/insights`, { metric }, t.access_token);
      const out = {};
      for (const d of j.data || []) out[d.name] = d.values?.[0]?.value ?? d.total_value?.value ?? null;
      try { Object.assign(out, splitOf(await get(`/${mediaId}/insights`, { metric: 'reach', breakdown: 'follow_type', metric_type: 'total_value' }, t.access_token))); } catch { /* non disponibile per questo contenuto */ }
      return { ...out, updated_at: nowIso() };
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

export function status() {
  const t = getToken('instagram');
  return {
    configured: !!(getSetting('instagram_app_id') && getSetting('instagram_app_secret')),
    connected: !!t,
    account: t?.account_name || null,
    picture: t?.account_picture || null,
    expires_at: t?.expires_at || null,
    expired: t?.expires_at ? new Date(t.expires_at) <= new Date() : false,
    note: 'Il token Instagram si rinnova da solo.',
  };
}

// ---------- commenti ----------
export async function listComments(mediaId) {
  const t = tokenOrThrow();
  const out = [];
  let url = `${GRAPH}/${v()}/${mediaId}/comments?${new URLSearchParams({
    fields: 'id,text,username,timestamp,like_count,hidden,replies{id,text,username,timestamp,like_count,hidden}',
    limit: '50', access_token: t.access_token,
  })}`;
  for (let page = 0; url && page < 10; page++) {
    const j = await getJson(url);
    for (const c of j.data || []) {
      out.push({ ...c, parent_id: null });
      for (const r of c.replies?.data || []) out.push({ ...r, parent_id: c.id });
    }
    url = j.paging?.next || null;
  }
  return { comments: out, me: (t.account_name || '').replace(/^@/, '') };
}

export async function replyComment(commentId, text) {
  const t = tokenOrThrow();
  return post(`/${commentId}/replies`, { message: text }, t.access_token);
}

export async function hideComment(commentId, hide = true) {
  const t = tokenOrThrow();
  return post(`/${commentId}`, { hide: hide ? 'true' : 'false' }, t.access_token);
}

// ---------- storie ----------
export async function publishStory(post_, mediaUrl) {
  const t = tokenOrThrow();
  const media = post_.channels.story.media.map(getMedia).filter(Boolean);
  if (!media.length) throw new Error('Storia: serve almeno un\'immagine o un video.');
  if (media.some((m) => m.kind === 'pdf')) throw new Error('Storia: niente PDF.');
  if (media.some((m) => m.kind === 'image' && m.mime !== 'image/jpeg')) throw new Error('Storia: le immagini devono essere JPEG.');
  const ids = [];
  for (const m of media) {
    const params = m.kind === 'video' ? { media_type: 'STORIES', video_url: mediaUrl(m) } : { media_type: 'STORIES', image_url: mediaUrl(m) };
    const c = await post(`/${t.account_id}/media`, params, t.access_token);
    await waitReady(c.id, t.access_token, m.kind === 'video');
    const pub = await post(`/${t.account_id}/media_publish`, { creation_id: c.id }, t.access_token);
    ids.push(pub.id);
  }
  log(post_.id, 'story', 'info', `${ids.length} storie pubblicate`);
  return { status: 'published', id: ids.join(','), url: t.account_name ? `https://www.instagram.com/stories/${t.account_name.replace(/^@/, '')}/` : null, at: nowIso() };
}

export async function followers() {
  const t = tokenOrThrow();
  const j = await get('/me', { fields: 'followers_count,media_count' }, t.access_token);
  return j.followers_count ?? null;
}
