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
// per scrivere il commento serve una pagina visibile: in una scheda in background LinkedIn non apre l'editor.
// apro una piccola finestra a parte, senza togliere il focus a quella su cui lavori, e la chiudo appena finito.
async function withWindow(url, fn, { waitMs = 6000 } = {}) {
  const w = await chrome.windows.create({ url, focused: false, type: 'normal', width: 1000, height: 900, left: 40, top: 40 });
  const tabId = w.tabs[0].id;
  try {
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 25000);
      const l = (id, info) => { if (id === tabId && info.status === 'complete') { clearTimeout(t); chrome.tabs.onUpdated.removeListener(l); resolve(); } };
      chrome.tabs.onUpdated.addListener(l);
    });
    await sleep(waitMs);
    return await fn(tabId);
  } finally {
    await sleep(rnd(1500, 3000));
    chrome.windows.remove(w.id).catch(() => {});
  }
}
async function run(tabId, func, args = []) {
  const [r] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  return r?.result;
}

// ---------- funzioni iniettate nelle pagine LinkedIn ----------
async function scrapeSearch() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // la pagina di LinkedIn scorre dentro <main>, non nella finestra
  const sc = [...document.querySelectorAll('main')].find((m) => m.scrollHeight > m.clientHeight + 50);
  const count = () => [...document.querySelectorAll('[role=listitem]')].filter((li) => /^(Post nel feed|Feed post)/.test(li.innerText)).length;
  let still = 0;
  for (let i = 0; i < 14 && still < 3; i++) {
    const before = count();
    if (sc) sc.scrollBy(0, sc.clientHeight * 0.9); else window.scrollBy(0, window.innerHeight * 0.9);
    await sleep(1600 + Math.random() * 1200);
    const more = [...document.querySelectorAll('button')].find((b) => /altri risultati|more results/i.test(b.innerText));
    if (more) { more.click(); await sleep(1500); }
    still = count() === before ? still + 1 : 0;
  }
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
    if (!li) { const sc = [...document.querySelectorAll('main')].find((m) => m.scrollHeight > m.clientHeight + 50); if (sc) sc.scrollBy(0, sc.clientHeight); else window.scrollBy(0, window.innerHeight); await sleep(1500 + Math.random() * 1000); }
  }
  if (!li) return { ok: false, error: 'Post non trovato nella pagina Attività dell\'autore' };
  li.scrollIntoView({ block: 'center' });
  await sleep(800 + Math.random() * 700);
  let ed = li.querySelector('[contenteditable="true"][role="textbox"]');
  if (!ed) {
    const btn = [...li.querySelectorAll('button')].find((b) => /^(commenta|comment)$/i.test((b.getAttribute('aria-label') || '').trim()));
    if (!btn) return { ok: false, error: 'Pulsante Commenta non trovato' };
    btn.click();
    for (let i = 0; i < 20 && !ed; i++) { await sleep(500); ed = li.querySelector('[contenteditable="true"][role="textbox"]'); }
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

async function progress(p) { await chrome.storage.local.set({ scanProgress: p }); }

// cerca finché non ha trovato `want` post nuovi (o ha fatto tutte le ricerche disponibili)
async function scan(want = 10) {
  if (busy) return 'occupato: sto già lavorando, riprova tra poco';
  busy = true; keepAlive(true);
  const P = { want, saved: 0, searches: 0, total: 0, running: true, started: new Date().toISOString(), last: '' };
  try {
    const cfg = await api('/api/li/config');
    const list = cfg.searches.sort(() => Math.random() - 0.5);
    const maxSearches = Math.min(list.length, Math.max(6, want * 2));
    P.total = maxSearches; await progress(P);
    const r = cfg.rules;
    for (const s of list.slice(0, maxSearches)) {
      if (P.saved >= want) break;
      P.searches++; P.last = s.keyword; await progress(P);
      const posts = await withTab(s.url, (tabId) => run(tabId, scrapeSearch), { waitMs: rnd(5000, 8000) }).catch(() => []);
      const found = (posts || []).map((p) => ({ ...p, category: s.category }))
        .filter((p) => (p.age_hours == null || p.age_hours <= r.max_age_hours) && (p.reactions || 0) >= r.min_reactions);
      let saved = 0;
      let why = '';
      if (found.length) {
        const res = await api('/api/li/candidates', { method: 'POST', body: JSON.stringify({ posts: found }) }); saved = res.saved || 0;
        why = Object.entries(res.skipped || {}).map(([k, v]) => `${v} ${k}`).join(', ');
      }
      const pre = (posts || []).length - found.length;
      if (pre) why = `${pre} vecchi o con poche reazioni${why ? `, ${why}` : ''}`;
      // follower degli autori appena salvati (scarta chi è fuori dai limiti)
      const need = saved ? await api('/api/li/need-followers') : [];
      const fl = [];
      for (const n of need) {
        const f = await withTab(n.activity_url, (tabId) => run(tabId, readFollowers), { waitMs: rnd(4000, 6000) }).catch(() => null);
        if (f != null) fl.push({ author_url: n.author_url, followers: f });
        await sleep(rnd(5000, 12000));
      }
      let removed = 0;
      if (fl.length) { const fr = await api('/api/li/followers', { method: 'POST', body: JSON.stringify({ list: fl }) }); removed = fr.removed || 0; }
      P.saved += Math.max(0, saved - removed);
      await progress(P);
      await log(`🔎 "${s.keyword}": ${posts?.length || 0} letti, ${Math.max(0, saved - removed)} nuovi utili (totale ${P.saved}/${want})${why ? ` · scartati: ${why}${removed ? `, ${removed} per follower` : ''}` : ''}`);
      if (P.saved < want) await sleep(rnd(10000, 25000));
    }
    await chrome.storage.local.set({ lastScan: new Date().toISOString() });
    const msg = P.saved >= want ? `✅ trovati ${P.saved} post nuovi` : `trovati ${P.saved} su ${want}: le ricerche di oggi sono finite (riprova più tardi o allarga i filtri)`;
    await log(msg);
    return msg;
  } catch (e) { await log(`⚠️ ${e.message}`); return e.message; } finally { P.running = false; await progress(P); busy = false; keepAlive(false); }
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
    const res = await withWindow(item.activity_url || item.url, async (tabId) => {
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
  if (msg.type === 'scan') { scan(Number(msg.want) || 10).then(reply); return true; }
  if (msg.type === 'compose') { api('/api/li/compose', { method: 'POST', body: JSON.stringify(msg.payload) }).then(reply, (e) => reply({ error: e.message })); return true; }
  if (msg.type === 'stats') { syncStats(true).then(reply); return true; }
  if (msg.type === 'postNow') { postNext().then(() => reply('ok')); return true; }
});
