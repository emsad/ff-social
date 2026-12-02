// FF Radar – service worker
const BASE = 'https://social.fabiofregoni.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (a, b) => Math.round(a + Math.random() * (b - a));

async function settings() {
  const s = await chrome.storage.local.get({ token: '', posting: true, lastScan: null, log: [] });
  return s;
}
async function log(msg) {
  const { log: l } = await chrome.storage.local.get({ log: [] });
  l.unshift(`${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} · ${msg}`);
  await chrome.storage.local.set({ log: l.slice(0, 30) });
}
async function api(path, opts = {}) {
  const { token } = await settings();
  if (!token) throw new Error('Token mancante: aprilo dall\'icona FF Radar');
  const res = await fetch(BASE + path, { ...opts, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || `Errore ${res.status}`);
  return j;
}

async function withTab(url, fn, { waitMs = 6000 } = {}) {
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 25000);
      const l = (id, info) => { if (id === tab.id && info.status === 'complete') { clearTimeout(t); chrome.tabs.onUpdated.removeListener(l); resolve(); } };
      chrome.tabs.onUpdated.addListener(l);
    });
    await sleep(waitMs);
    return await fn(tab.id);
  } finally {
    await sleep(rnd(800, 2000));
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}
async function run(tabId, func, args = []) {
  const [r] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  return r?.result;
}

// ---------- funzioni iniettate nelle pagine LinkedIn ----------
async function scrapeSearch() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 3; i++) { window.scrollBy(0, window.innerHeight * 0.9); await sleep(1800 + Math.random() * 1500); }
  const num = (s) => { const m = String(s || '').replace(/\./g, '').match(/\d+/); return m ? Number(m[0]) : 0; };
  const ageH = (s) => { const m = String(s).match(/^(\d+)\s*(min|m|h|o|g|d|sett|w|mes)/i); if (!m) return null; const n = +m[1]; const u = m[2].toLowerCase(); return u.startsWith('m') && u !== 'mes' ? n / 60 : u === 'h' || u === 'o' ? n : u === 'g' || u === 'd' ? n * 24 : u.startsWith('s') || u === 'w' ? n * 168 : n * 720; };
  const out = [];
  for (const li of document.querySelectorAll('[role=listitem]')) {
    const lines = li.innerText.split('\n').map((s) => s.trim()).filter(Boolean);
    if (lines[0] !== 'Post nel feed' && lines[0] !== 'Feed post') continue;
    const a = li.querySelector('a[href*="/in/"], a[href*="/company/"]');
    if (!a) continue;
    const timeLine = lines.find((l) => /^\d+\s*(min|m|h|o|g|d|sett|w|mes)\b.*•?$/i.test(l));
    const reactBtn = [...li.querySelectorAll('[aria-label]')].find((e) => /reazion/i.test(e.getAttribute('aria-label')));
    const reactTxt = [...li.querySelectorAll('*')].find((e) => e.childElementCount === 0 && /^\d[\d.]*\s+reazion/i.test(e.textContent.trim()));
    const commBtn = [...li.querySelectorAll('button')].find((b) => /^commenta$/i.test((b.getAttribute('aria-label') || '').trim()));
    const commTxt = [...li.querySelectorAll('*')].find((e) => e.childElementCount === 0 && /^\d[\d.]*\s+comment/i.test(e.textContent.trim()));
    const startIdx = timeLine ? lines.indexOf(timeLine) + 1 : 3;
    const body = lines.slice(startIdx).filter((l) => !/^(Segui|… altro|Mostra traduzione|\+\d+|\d+|​)$/.test(l)).join('\n');
    out.push({
      author: lines[1],
      author_url: a.href.split('?')[0],
      age_hours: timeLine ? ageH(timeLine) : null,
      reactions: reactTxt ? num(reactTxt.textContent) : num(reactBtn?.innerText),
      comments: commTxt ? num(commTxt.textContent) : num(commBtn?.innerText),
      text: body.slice(0, 3000),
      key: `${a.href.split('?')[0]}|${body.replace(/\s+/g, ' ').slice(0, 80)}`,
    });
  }
  return out;
}

function readFollowers() {
  const t = document.body.innerText;
  const m = t.match(/Follower\s*\n\s*([\d.]+)/i) || t.match(/([\d.]+)\s*follower/i);
  return m ? Number(m[1].replace(/\./g, '')) : null;
}

async function postComment(snippet, comment) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const target = norm(snippet).slice(0, 60);
  let li = null;
  for (let i = 0; i < 6 && !li; i++) {
    li = [...document.querySelectorAll('[role=listitem]')].find((x) => norm(x.innerText).includes(target));
    if (!li) { window.scrollBy(0, window.innerHeight); await sleep(1500 + Math.random() * 1000); }
  }
  if (!li) return { ok: false, error: 'Post non trovato nella pagina Attività dell\'autore' };
  li.scrollIntoView({ block: 'center' });
  await sleep(800 + Math.random() * 700);
  let ed = li.querySelector('[contenteditable="true"][role="textbox"]');
  if (!ed) {
    const btn = [...li.querySelectorAll('button')].find((b) => /^(commenta|comment)$/i.test((b.getAttribute('aria-label') || '').trim()));
    if (!btn) return { ok: false, error: 'Pulsante Commenta non trovato' };
    btn.click();
    for (let i = 0; i < 10 && !ed; i++) { await sleep(500); ed = li.querySelector('[contenteditable="true"][role="textbox"]'); }
  }
  if (!ed) return { ok: false, error: 'Editor del commento non trovato' };
  ed.focus();
  await sleep(400);
  document.execCommand('insertText', false, comment);
  await sleep(1200 + Math.random() * 800);
  if (!norm(ed.innerText).includes(norm(comment).slice(0, 30))) return { ok: false, error: 'Il testo non è stato inserito nell\'editor' };
  const submit = [...li.querySelectorAll('button')].reverse().find((b) => /^(commenta|pubblica|comment|post)$/i.test((b.innerText || '').trim()) && !b.getAttribute('aria-label') && !b.disabled);
  if (!submit) return { ok: false, error: 'Pulsante di invio non trovato' };
  submit.click();
  for (let i = 0; i < 12; i++) {
    await sleep(700);
    const left = norm(ed.innerText);
    if (!left || left === '') {
      if (norm(li.innerText).split(norm(comment).slice(0, 40)).length > 1) return { ok: true };
    }
  }
  return norm(li.innerText).includes(norm(comment).slice(0, 40)) ? { ok: true } : { ok: false, error: 'Inviato ma non vedo il commento: controlla sul post' };
}

function pageText() { return (document.querySelector('main') || document.body).innerText; }

// ---------- azioni ----------
let busy = false;
// il service worker si spegne dopo 30 s di inattività: durante i lavori lunghi lo tengo sveglio
let keep = null;
const keepAlive = (on) => { if (on && !keep) keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000); if (!on && keep) { clearInterval(keep); keep = null; } };

async function scan() {
  if (busy) return 'occupato';
  busy = true; keepAlive(true);
  try {
    const cfg = await api('/api/li/config');
    const searches = cfg.searches.sort(() => Math.random() - 0.5).slice(0, 6);
    let found = [];
    for (const s of searches) {
      const posts = await withTab(s.url, (tabId) => run(tabId, scrapeSearch), { waitMs: rnd(5000, 8000) }).catch(() => []);
      found.push(...(posts || []).map((p) => ({ ...p, category: s.category })));
      await log(`🔎 "${s.keyword}": ${posts?.length || 0} post`);
      await sleep(rnd(15000, 35000));
    }
    const r = cfg.rules;
    found = found.filter((p) => (p.age_hours == null || p.age_hours <= r.max_age_hours) && (p.reactions || 0) >= r.min_reactions);
    const res = await api('/api/li/candidates', { method: 'POST', body: JSON.stringify({ posts: found }) });
    await log(`📥 inviati ${found.length}, salvati ${res.saved}`);
    // follower degli autori nuovi (max 10, con pause)
    const need = await api('/api/li/need-followers');
    const list = [];
    for (const n of need) {
      const f = await withTab(n.activity_url, (tabId) => run(tabId, readFollowers), { waitMs: rnd(4000, 7000) }).catch(() => null);
      if (f != null) list.push({ author_url: n.author_url, followers: f });
      await sleep(rnd(8000, 20000));
    }
    if (list.length) { const fr = await api('/api/li/followers', { method: 'POST', body: JSON.stringify({ list }) }); await log(`👥 follower letti: ${list.length}, scartati ${fr.removed}`); }
    await chrome.storage.local.set({ lastScan: new Date().toISOString() });
    return `ok: ${res.saved} nuovi`;
  } catch (e) { await log(`⚠️ ${e.message}`); return e.message; } finally { busy = false; keepAlive(false); }
}

// statistiche dei miei post e del profilo, una volta ogni ~20 h
async function syncStats(force = false) {
  if (busy) return 'occupato';
  const { token, lastStats } = await chrome.storage.local.get({ token: '', lastStats: null });
  if (!token) return 'token mancante';
  if (!force && lastStats && Date.now() - new Date(lastStats).getTime() < 3 * 3600000) return 'già fatto';
  busy = true; keepAlive(true);
  try {
    const todo = await api('/api/li/stats-todo');
    if (todo.profile) {
      const t = await withTab(todo.profile_url, (tabId) => run(tabId, pageText), { waitMs: rnd(4000, 6000) }).catch(() => null);
      if (t) { const r = await api('/api/li/profile', { method: 'POST', body: JSON.stringify({ text: t }) }).catch((e) => ({ error: e.message })); await log(r.error ? `⚠️ profilo: ${r.error}` : `📊 profilo: ${r.followers} follower`); }
      await sleep(rnd(5000, 12000));
    }
    for (const p of todo.posts.slice(0, 8)) {
      const t = await withTab(p.analytics_url, (tabId) => run(tabId, pageText), { waitMs: rnd(4000, 7000) }).catch(() => null);
      if (t) { const r = await api('/api/linkedin/import', { method: 'POST', body: JSON.stringify({ text: t, post_id: p.id }) }).catch((e) => ({ error: e.message })); await log(r.error ? `⚠️ ${p.title}: ${r.error}` : `📊 ${p.title}: ${r.metrics?.impressions ?? '?'} impressioni`); }
      await sleep(rnd(6000, 15000));
    }
    await chrome.storage.local.set({ lastStats: new Date().toISOString() });
    return `ok: ${todo.posts.length} post${todo.profile ? ' + profilo' : ''}`;
  } catch (e) { await log(`⚠️ statistiche: ${e.message}`); return e.message; } finally { busy = false; keepAlive(false); }
}

async function postNext() {
  if (busy) return;
  const { posting, token } = await settings();
  if (!posting || !token) return;
  busy = true; keepAlive(true);
  let item = null;
  try {
    const r = await api('/api/li/next');
    if (!r.item) return;
    item = r.item;
    await log(`✍️ commento a ${item.author}…`);
    const res = await withTab(item.activity_url || item.url, async (tabId) => {
      const followers = await run(tabId, readFollowers).catch(() => null);
      const out = await run(tabId, postComment, [item.snippet, item.comment]);
      return { ...(out || { ok: false, error: 'nessuna risposta dalla pagina' }), followers };
    }, { waitMs: rnd(5000, 8000) });
    await api(`/api/li/targets/${item.id}/report`, { method: 'POST', body: JSON.stringify(res) });
    await log(res.ok ? `✅ pubblicato su ${item.author}` : `❌ ${item.author}: ${res.error}`);
  } catch (e) {
    if (item) await api(`/api/li/targets/${item.id}/report`, { method: 'POST', body: JSON.stringify({ ok: false, error: e.message }) }).catch(() => {});
    await log(`⚠️ ${e.message}`);
  } finally { busy = false; keepAlive(false); }
}

const setup = () => { chrome.alarms.create('poll', { periodInMinutes: 1 }); chrome.alarms.create('stats', { delayInMinutes: 1, periodInMinutes: 60 }); };
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'poll') postNext(); if (a.name === 'stats') syncStats(); });
chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  if (msg.type === 'scan') { scan().then(reply); return true; }
  if (msg.type === 'stats') { syncStats(true).then(reply); return true; }
  if (msg.type === 'postNow') { postNext().then(() => reply('ok')); return true; }
});
