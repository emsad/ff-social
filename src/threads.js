import { getSetting, getToken, saveToken, getMedia, log } from './db.js';
import { sleep, nowIso } from './util.js';

const GRAPH = 'https://graph.threads.net';
export const TH_SCOPES = 'threads_basic,threads_content_publish,threads_manage_insights,threads_manage_replies,threads_read_replies';
const v = () => getSetting('threads_version', '') || 'v1.0';

export function redirectUri(base) {
  return `${base}/oauth/threads/callback`;
}

export function authUrl(base, state) {
  const appId = getSetting('threads_app_id');
  if (!appId || !getSetting('threads_app_secret')) throw new Error('Inserisci prima ID app e chiave segreta Threads nelle Connessioni.');
  const p = new URLSearchParams({ client_id: appId, redirect_uri: redirectUri(base), scope: TH_SCOPES, response_type: 'code', state });
  return `https://threads.net/oauth/authorize?${p}`;
}

async function getJson(url) {
  const res = await fetch(url);
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(`Threads: ${json.error?.error_user_msg || json.error?.message || res.statusText}`);
  return json;
}

export async function handleCallback(base, rawCode) {
  const code = String(rawCode).replace(/#_$/, '');
  const res = await fetch(`${GRAPH}/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: getSetting('threads_app_id'), client_secret: getSetting('threads_app_secret'),
      grant_type: 'authorization_code', redirect_uri: redirectUri(base), code,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) throw new Error(`Threads: ${body.error?.message || body.error_message || 'scambio codice fallito'}`);
  const long = await getJson(`${GRAPH}/access_token?${new URLSearchParams({
    grant_type: 'th_exchange_token', client_secret: getSetting('threads_app_secret'), access_token: body.access_token,
  })}`);
  const me = await getJson(`${GRAPH}/${v()}/me?${new URLSearchParams({ fields: 'id,username,threads_profile_picture_url', access_token: long.access_token })}`);
  saveToken('threads', {
    access_token: long.access_token,
    expires_at: new Date(Date.now() + (long.expires_in || 5184000) * 1000).toISOString(),
    account_id: String(me.id || body.user_id),
    account_name: me.username ? `@${me.username}` : null,
    account_picture: me.threads_profile_picture_url || null,
  });
  return me;
}

export async function refreshIfNeeded(days = 20) {
  const t = getToken('threads');
  if (!t?.expires_at) return false;
  const left = new Date(t.expires_at) - Date.now();
  if (left <= 0 || left > days * 86400000) return false;
  const j = await getJson(`${GRAPH}/refresh_access_token?${new URLSearchParams({ grant_type: 'th_refresh_token', access_token: t.access_token })}`);
  saveToken('threads', { access_token: j.access_token, expires_at: new Date(Date.now() + (j.expires_in || 5184000) * 1000).toISOString() });
  log(null, 'threads', 'info', 'Token Threads rinnovato automaticamente');
  return true;
}

function tokenOrThrow() {
  const t = getToken('threads');
  if (!t) throw new Error('Threads non collegato.');
  if (t.expires_at && new Date(t.expires_at) <= new Date()) throw new Error('Token Threads scaduto: ricollega l\'account.');
  return t;
}

async function post(path, params, token) {
  const res = await fetch(`${GRAPH}/${v()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, access_token: token }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(`Threads: ${json.error?.error_user_msg || json.error?.message || res.statusText}`);
  return json;
}
const get = (path, params, token) => getJson(`${GRAPH}/${v()}${path}?${new URLSearchParams({ ...params, access_token: token })}`);

async function waitReady(id, token, video) {
  for (let i = 0; i < (video ? 60 : 20); i++) {
    const j = await get(`/${id}`, { fields: 'status,error_message' }, token);
    if (j.status === 'FINISHED' || j.status === 'PUBLISHED') return;
    if (j.status === 'ERROR' || j.status === 'EXPIRED') throw new Error(`Threads: elaborazione fallita (${j.error_message || j.status})`);
    await sleep(video ? 5000 : 2000);
  }
  throw new Error('Threads: media ancora in elaborazione dopo il timeout');
}

export async function publish(post_, mediaUrl) {
  const t = tokenOrThrow();
  const ch = post_.channels.threads;
  const media = ch.media.map(getMedia).filter(Boolean);
  if (media.length !== ch.media.length) throw new Error('Alcuni media Threads non esistono più nella libreria.');
  if (media.some((m) => m.kind === 'pdf')) throw new Error('Threads non accetta PDF: usa le immagini delle slide.');
  if (media.length > 20) throw new Error('Threads: massimo 20 elementi in un carosello.');
  if (!media.length && !ch.text.trim()) throw new Error('Threads: post vuoto.');
  const uid = t.account_id;
  const text = ch.text || '';
  const item = (m, extra = {}) => (m.kind === 'video'
    ? { media_type: 'VIDEO', video_url: mediaUrl(m), ...extra }
    : { media_type: 'IMAGE', image_url: mediaUrl(m), ...extra });

  let creationId;
  if (!media.length) {
    creationId = (await post(`/${uid}/threads`, { media_type: 'TEXT', text }, t.access_token)).id;
    await waitReady(creationId, t.access_token, false);
  } else if (media.length === 1) {
    creationId = (await post(`/${uid}/threads`, item(media[0], { text }), t.access_token)).id;
    await waitReady(creationId, t.access_token, media[0].kind === 'video');
  } else {
    const children = [];
    for (const m of media) {
      const c = await post(`/${uid}/threads`, item(m, { is_carousel_item: 'true' }), t.access_token);
      await waitReady(c.id, t.access_token, m.kind === 'video');
      children.push(c.id);
    }
    log(post_.id, 'threads', 'info', `Carosello: ${children.length} elementi pronti`);
    creationId = (await post(`/${uid}/threads`, { media_type: 'CAROUSEL', children: children.join(','), text }, t.access_token)).id;
    await waitReady(creationId, t.access_token, false);
  }
  const pub = await post(`/${uid}/threads_publish`, { creation_id: creationId }, t.access_token);
  let url = null;
  try { url = (await get(`/${pub.id}`, { fields: 'permalink' }, t.access_token)).permalink; } catch { /* non bloccante */ }
  return { status: 'published', id: pub.id, url, at: nowIso() };
}

export async function metrics(mediaId) {
  const t = tokenOrThrow();
  const j = await get(`/${mediaId}/insights`, { metric: 'views,likes,replies,reposts,quotes,shares' }, t.access_token);
  const out = {};
  for (const d of j.data || []) out[d.name] = d.values?.[0]?.value ?? d.total_value?.value ?? null;
  return { ...out, updated_at: nowIso() };
}

export function status() {
  const t = getToken('threads');
  return {
    configured: !!(getSetting('threads_app_id') && getSetting('threads_app_secret')),
    connected: !!t,
    account: t?.account_name || null,
    picture: t?.account_picture || null,
    expires_at: t?.expires_at || null,
    expired: t?.expires_at ? new Date(t.expires_at) <= new Date() : false,
    note: 'Il token Threads si rinnova da solo.',
  };
}

// ---------- risposte ----------
export async function listComments(mediaId) {
  const t = tokenOrThrow();
  const out = [];
  let url = `${GRAPH}/${v()}/${mediaId}/conversation?${new URLSearchParams({
    fields: 'id,text,username,timestamp,hide_status,replied_to,is_reply_owned_by_me',
    reverse: 'false', access_token: t.access_token,
  })}`;
  for (let page = 0; url && page < 10; page++) {
    const j = await getJson(url);
    for (const r of j.data || []) {
      out.push({
        id: r.id, text: r.text || '', username: r.username, timestamp: r.timestamp, like_count: 0,
        hidden: ['HIDDEN', 'COVERED'].includes(r.hide_status),
        parent_id: r.replied_to?.id && r.replied_to.id !== mediaId ? r.replied_to.id : null,
        own: !!r.is_reply_owned_by_me,
      });
    }
    url = j.paging?.next || null;
  }
  return { comments: out, me: (t.account_name || '').replace(/^@/, '') };
}

export async function replyComment(replyId, text) {
  const t = tokenOrThrow();
  const c = await post(`/${t.account_id}/threads`, { media_type: 'TEXT', text, reply_to_id: replyId }, t.access_token);
  await waitReady(c.id, t.access_token, false);
  return post(`/${t.account_id}/threads_publish`, { creation_id: c.id }, t.access_token);
}

export async function hideComment(replyId, hide = true) {
  const t = tokenOrThrow();
  return post(`/${replyId}/manage_reply`, { hide: hide ? 'true' : 'false' }, t.access_token);
}

export async function followers() {
  const t = tokenOrThrow();
  const j = await get(`/${t.account_id}/threads_insights`, { metric: 'followers_count' }, t.access_token);
  const d = (j.data || [])[0];
  return d?.total_value?.value ?? d?.values?.[0]?.value ?? null;
}
