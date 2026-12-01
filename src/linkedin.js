import fs from 'node:fs';
import { getSetting, getToken, saveToken, getMedia, mediaPath, log } from './db.js';
import { sleep, nowIso } from './util.js';

const API = 'https://api.linkedin.com/rest';
export const LI_SCOPES = 'openid profile email w_member_social';

function version() {
  return getSetting('linkedin_version', '') || process.env.LINKEDIN_VERSION || '202605';
}

export function redirectUri(base) {
  return `${base}/oauth/linkedin/callback`;
}

export function authUrl(base, state) {
  const clientId = getSetting('linkedin_client_id');
  if (!clientId || !getSetting('linkedin_client_secret')) throw new Error('Inserisci prima Client ID e Client Secret di LinkedIn nelle Connessioni.');
  const p = new URLSearchParams({
    response_type: 'code', client_id: clientId, redirect_uri: redirectUri(base), state, scope: LI_SCOPES,
  });
  return `https://www.linkedin.com/oauth/v2/authorization?${p}`;
}

export async function handleCallback(base, code) {
  const res = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code', code, redirect_uri: redirectUri(base),
      client_id: getSetting('linkedin_client_id'), client_secret: getSetting('linkedin_client_secret'),
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) throw new Error(body.error_description || body.error || `Errore token LinkedIn (${res.status})`);
  const me = await fetch('https://api.linkedin.com/v2/userinfo', { headers: { Authorization: `Bearer ${body.access_token}` } })
    .then((r) => r.json()).catch(() => ({}));
  if (!me.sub) throw new Error('Impossibile leggere il profilo LinkedIn (userinfo).');
  saveToken('linkedin', {
    access_token: body.access_token,
    expires_at: new Date(Date.now() + (body.expires_in || 5184000) * 1000).toISOString(),
    account_id: me.sub,
    account_name: me.name || [me.given_name, me.family_name].filter(Boolean).join(' '),
    account_picture: me.picture || null,
  });
  return me;
}

function tokenOrThrow() {
  const t = getToken('linkedin');
  if (!t) throw new Error('LinkedIn non collegato.');
  if (t.expires_at && new Date(t.expires_at) <= new Date()) throw new Error('Token LinkedIn scaduto: rinnova la connessione.');
  return t;
}

async function api(method, path, token, body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'LinkedIn-Version': version(),
      'X-Restli-Protocol-Version': '2.0.0',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
  if (!res.ok) {
    throw new Error(`LinkedIn ${res.status}: ${json.message || json.raw || text || res.statusText}`);
  }
  return { json, headers: res.headers };
}

async function putBinary(url, token, buf, contentType) {
  const res = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': contentType || 'application/octet-stream' },
    body: buf,
  });
  if (!res.ok) throw new Error(`Upload LinkedIn fallito (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return res.headers.get('etag');
}

async function waitAvailable(kind, urn, token, attempts = 30) {
  for (let i = 0; i < attempts; i++) {
    const { json } = await api('GET', `/${kind}/${encodeURIComponent(urn)}`, token);
    if (json.status === 'AVAILABLE') return;
    if (json.status === 'PROCESSING_FAILED') throw new Error(`LinkedIn: elaborazione ${kind} fallita`);
    await sleep(kind === 'videos' ? 5000 : 2000);
  }
  throw new Error(`LinkedIn: ${kind} ancora in elaborazione dopo il timeout`);
}

async function uploadImage(m, t, owner) {
  const { json } = await api('POST', '/images?action=initializeUpload', t.access_token, { initializeUploadRequest: { owner } });
  await putBinary(json.value.uploadUrl, t.access_token, fs.readFileSync(mediaPath(m)), m.mime);
  return json.value.image;
}

async function uploadDocument(m, t, owner) {
  const { json } = await api('POST', '/documents?action=initializeUpload', t.access_token, { initializeUploadRequest: { owner } });
  await putBinary(json.value.uploadUrl, t.access_token, fs.readFileSync(mediaPath(m)), 'application/pdf');
  await waitAvailable('documents', json.value.document, t.access_token);
  return json.value.document;
}

async function uploadVideo(m, t, owner) {
  const buf = fs.readFileSync(mediaPath(m));
  const { json } = await api('POST', '/videos?action=initializeUpload', t.access_token, {
    initializeUploadRequest: { owner, fileSizeBytes: buf.length, uploadCaptions: false, uploadThumbnail: false },
  });
  const v = json.value;
  const etags = [];
  for (const ins of v.uploadInstructions) {
    const part = buf.subarray(ins.firstByte, ins.lastByte + 1);
    etags.push(await putBinary(ins.uploadUrl, t.access_token, part, 'application/octet-stream'));
  }
  await api('POST', '/videos?action=finalizeUpload', t.access_token, {
    finalizeUploadRequest: { video: v.video, uploadToken: v.uploadToken || '', uploadedPartIds: etags },
  });
  await waitAvailable('videos', v.video, t.access_token, 60);
  return v.video;
}

/** LinkedIn "little text": va fatto l'escape dei caratteri riservati, gli hashtag restano cliccabili */
export function toLittleText(text = '') {
  const parts = String(text).split(/(#[\p{L}\p{N}_]+)/u);
  return parts.map((p) => {
    if (/^#[\p{L}\p{N}_]+$/u.test(p)) return `{hashtag|\\#|${p.slice(1)}}`;
    return p.replace(/([\\|{}@\[\]()<>#*_~])/g, '\\$1');
  }).join('');
}

function titleFrom(m) {
  return (m.name || 'Documento').replace(/\.[a-z0-9]+$/i, '').slice(0, 100);
}

export async function publish(post) {
  const t = tokenOrThrow();
  const owner = `urn:li:person:${t.account_id}`;
  const ch = post.channels.linkedin;
  const media = ch.media.map(getMedia).filter(Boolean);
  if (ch.media.length && media.length !== ch.media.length) throw new Error('Alcuni media LinkedIn non esistono più nella libreria.');

  const body = {
    author: owner,
    commentary: toLittleText(ch.text),
    visibility: 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };

  const pdfs = media.filter((m) => m.kind === 'pdf');
  const videos = media.filter((m) => m.kind === 'video');
  const images = media.filter((m) => m.kind === 'image');

  if (pdfs.length) {
    if (media.length > 1) throw new Error('LinkedIn: un post documento può avere un solo PDF e nessun altro media.');
    log(post.id, 'linkedin', 'info', `Caricamento PDF ${pdfs[0].name}`);
    body.content = { media: { title: titleFrom(pdfs[0]), id: await uploadDocument(pdfs[0], t, owner) } };
  } else if (videos.length) {
    if (media.length > 1) throw new Error('LinkedIn: un post video può avere un solo video.');
    log(post.id, 'linkedin', 'info', `Caricamento video ${videos[0].name}`);
    body.content = { media: { title: titleFrom(videos[0]), id: await uploadVideo(videos[0], t, owner) } };
  } else if (images.length === 1) {
    body.content = { media: { id: await uploadImage(images[0], t, owner) } };
  } else if (images.length > 1) {
    if (images.length > 20) throw new Error('LinkedIn: massimo 20 immagini.');
    const ids = [];
    for (const im of images) ids.push({ id: await uploadImage(im, t, owner) });
    body.content = { multiImage: { images: ids } };
  } else if (!ch.text.trim()) {
    throw new Error('LinkedIn: post vuoto (né testo né media).');
  }

  const { headers, json } = await api('POST', '/posts', t.access_token, body);
  const urn = headers.get('x-restli-id') || json.id;
  if (!urn) throw new Error('LinkedIn non ha restituito l\'ID del post.');
  return { status: 'published', id: urn, url: `https://www.linkedin.com/feed/update/${urn}/`, at: nowIso() };
}

export function status() {
  const t = getToken('linkedin');
  return {
    configured: !!(getSetting('linkedin_client_id') && getSetting('linkedin_client_secret')),
    connected: !!t,
    account: t?.account_name || null,
    picture: t?.account_picture || null,
    expires_at: t?.expires_at || null,
    expired: t?.expires_at ? new Date(t.expires_at) <= new Date() : false,
    note: 'LinkedIn non permette il rinnovo automatico: ogni ~60 giorni serve un clic su "Rinnova".',
  };
}
