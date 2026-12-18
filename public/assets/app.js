/* FF Social – interfaccia */
(() => {
'use strict';

const TZ = 'Europe/Rome';
const CH = ['linkedin', 'instagram', 'threads', 'story'];
const CH_NAME = { linkedin: 'LinkedIn', instagram: 'Instagram', threads: 'Threads', story: 'Storia IG', youtube: 'YouTube' };
const CH_LIMIT = { linkedin: 3000, instagram: 2200, threads: 500, story: 0 };
const ST_LABEL = { draft: 'Bozza', scheduled: 'Programmato', publishing: 'In pubblicazione', published: 'Pubblicato', partial: 'Pubblicato in parte', failed: 'Errore' };
const ICON = {
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3z"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.75h4V21H3zM9.5 9.75h3.8v1.6h.06c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.77 2.65 4.77 6.1V21h-4v-4.95c0-1.18-.02-2.7-1.65-2.7-1.65 0-1.9 1.29-1.9 2.62V21h-4z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
  threads: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M16.5 11.2c-.3-2.6-2-4-4.5-4-2.3 0-3.9 1.3-4.2 3.2M12 21c-5 0-8-3.2-8-9s3-9 8-9c4.3 0 7 2.3 7.8 6"/><path d="M8.6 15.2c0 1.6 1.4 2.6 3.2 2.6 2.4 0 4.3-1.6 4.3-5.2 0-.6 0-1-.1-1.4-1-.3-2.1-.4-3.1-.4-2.6 0-4.3 1.2-4.3 2.8"/></svg>',
  story: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="4 2.2"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8" stroke-dasharray="none"/></svg>',
  pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m15 18-6-6 6-6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/></svg>',
};

const S = { view: 'calendario', mode: localStorage.getItem('ffs_mode') || 'month', cursor: todayYmd(), posts: [], media: [], status: null, listFilter: 'upcoming' };
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------------- date / fuso ----------------
function partsIn(date) {
  const o = {};
  for (const p of new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date)) o[p.type] = p.value;
  return o;
}
function todayYmd() { const p = partsIn(new Date()); return `${p.year}-${p.month}-${p.day}`; }
function isoToLocal(iso) { if (!iso) return { date: '', time: '' }; const p = partsIn(new Date(iso)); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; }
function localToIso(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = (time || '09:00').split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const off = (t) => { const p = partsIn(new Date(t)); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000; };
  let ts = guess - off(guess);
  ts = guess - off(ts);
  return new Date(ts).toISOString();
}
const ymdToDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const dateToYmd = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = ymdToDate(s); d.setUTCDate(d.getUTCDate() + n); return dateToYmd(d); };
const weekday = (s) => (ymdToDate(s).getUTCDay() + 6) % 7; // 0 = lunedì
const fmt = (s, opts) => new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', ...opts }).format(ymdToDate(s));
function relDays(iso) { return Math.floor((new Date(iso) - Date.now()) / 86400000); }

// ---------------- API ----------------
async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { ...(opts.body && !(opts.body instanceof Blob) ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) } });
  if (res.status === 401) { location.reload(); throw new Error('Sessione scaduta'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Errore ${res.status}`);
  return data;
}
function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = msg;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), kind === 'err' ? 7000 : 3200);
}

async function loadAll() {
  const [posts, media, status] = await Promise.all([api('/api/posts'), api('/api/media'), api('/api/status')]);
  if (S.status?.version && status.version && S.status.version !== status.version && !ED && !$('.modal')) { location.reload(); return; }
  S.posts = posts; S.media = media; S.status = status;
  renderNavDots(); renderBanner();
}
async function reloadPosts() { S.posts = await api('/api/posts'); }

// ---------------- helpers post ----------------
function postDay(p) { return p.scheduled_at ? isoToLocal(p.scheduled_at).date : null; }
function postTime(p) { return p.scheduled_at ? isoToLocal(p.scheduled_at).time : '--:--'; }
function enabledCh(p) { return CH.filter((c) => p.channels[c]?.enabled); }
function postTitle(p) {
  if (p.title) return p.title;
  for (const c of CH) { const t = p.channels[c]?.text?.trim(); if (t) return t.split('\n')[0].slice(0, 80); }
  return 'Post senza titolo';
}
function coverMedia(p) {
  const order = ['instagram', 'threads', 'linkedin', 'story'];
  for (const c of order) { if (!p.channels[c]?.enabled) continue; const id = p.channels[c].media[0]; if (id && p.media[id]) return { m: p.media[id], count: p.channels[c].media.length }; }
  for (const c of order) { const id = p.channels[c]?.media[0]; if (id && p.media?.[id]) return { m: p.media[id], count: p.channels[c].media.length }; }
  return null;
}
function thumbHtml(p, cls = 'thumb') {
  const cm = coverMedia(p);
  if (!cm) return `<div class="${cls}">Aa</div>`;
  if (cm.m.kind === 'image') return `<div class="${cls}" style="background-image:url('${cm.m.url}')">${cls === 'wimg' && cm.count > 1 ? `<span class="count">1/${cm.count}</span>` : ''}</div>`;
  if (cm.m.kind === 'pdf') return `<div class="${cls}" style="color:#D93025">PDF</div>`;
  return `<div class="${cls}" style="background:#222;color:#fff">▶</div>`;
}
const chBadges = (list, lg = false) => `<span class="chs">${list.map((c) => `<span class="ch ch-${c}${lg ? ' ch-lg' : ''}" title="${CH_NAME[c]}">${ICON[c]}</span>`).join('')}</span>`;
const pill = (st) => `<span class="pill st-${st}">${ST_LABEL[st] || st}</span>`;

// ---------------- nav ----------------
function renderNavDots() {
  const todo = (S.status?.comments?.todo || 0) + (S.status?.li_radar?.ready || 0);
  const nb = $('#navComments'); if (nb) { nb.textContent = todo; nb.classList.toggle('hidden', !todo); }
  const ns = $('#navStats'); const lt = S.status?.linkedin_todo || 0; if (ns) { ns.textContent = lt; ns.classList.toggle('hidden', !lt); ns.title = 'Statistiche LinkedIn da aggiornare'; }
  const c = S.status?.connections || {};
  $('#navDots').innerHTML = CH.map((k) => {
    const x = c[k] || {};
    const cls = !x.connected ? '' : x.expired ? 'err' : (x.expires_at && relDays(x.expires_at) < 10 ? 'warn' : 'ok');
    return `<i class="dot ${cls}" title="${CH_NAME[k]}"></i>`;
  }).join('');
}
function renderBanner() {
  const c = S.status?.connections || {};
  const msgs = [];
  const upcoming = S.posts.filter((p) => p.status === 'scheduled');
  for (const k of CH) {
    const x = c[k] || {};
    const used = upcoming.some((p) => p.channels[k]?.enabled);
    if (x.connected && x.expired) msgs.push(['err', `${CH_NAME[k]}: connessione scaduta. I post non usciranno finché non la rinnovi.`]);
    else if (x.connected && x.expires_at && relDays(x.expires_at) < 10 && k === 'linkedin') msgs.push(['warn', `LinkedIn scade tra ${Math.max(0, relDays(x.expires_at))} giorni: un clic su "Rinnova" e sei a posto per altri 2 mesi.`]);
    else if (!x.connected && used) msgs.push(['err', `${CH_NAME[k]} non è collegato ma hai post programmati su questo canale.`]);
  }
  $('#banner').innerHTML = msgs.map(([k, m]) => `<div class="banner ${k}">${k === 'err' ? '⚠️' : '⏳'} ${esc(m)}<a class="btn btn-sm" href="#connessioni">Vai alle connessioni</a></div>`).join('');
}

function setActiveNav() { $$('.nav-item[data-nav]').forEach((b) => b.classList.toggle('active', b.dataset.nav === S.view)); }

// ---------------- router ----------------
function route() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'calendario';
  const [a, b] = h.split('/');
  if (a === 'post' && b) { if (!$('.drawer')) renderView(); openEditor(Number(b)); return; }
  if (a === 'nuovo') { if (!$('.drawer')) renderView(); openEditor(null, b); return; }
  closeEditor(true);
  if (['calendario', 'lista', 'media', 'connessioni', 'statistiche', 'commenti'].includes(a)) S.view = a;
  renderView();
}
let lastViewHash = '#calendario';
function renderView() {
  setActiveNav();
  lastViewHash = `#${S.view}`;
  if (S.view !== 'statistiche') killCharts();
  ({ calendario: renderCalendar, lista: renderList, media: renderMedia, connessioni: renderConnections, statistiche: renderStats, commenti: renderComments })[S.view]();
}

// ---------------- calendario ----------------
function renderCalendar() {
  const cur = S.cursor;
  const isMonth = S.mode === 'month';
  let title;
  if (isMonth) title = fmt(cur, { month: 'long', year: 'numeric' });
  else {
    const start = addDays(cur, -weekday(cur));
    title = `${fmt(start, { day: 'numeric', month: 'short' })} – ${fmt(addDays(start, 6), { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }
  const drafts = S.posts.filter((p) => p.status === 'draft').length;
  $('#topbar').innerHTML = `
    <h1>${esc(title)}</h1>
    <button class="btn btn-icon" id="prev" title="Precedente">${ICON.left}</button>
    <button class="btn btn-sm" id="today">Oggi</button>
    <button class="btn btn-icon" id="next" title="Successivo">${ICON.right}</button>
    <div class="spacer"></div>
    ${drafts ? `<a class="btn btn-sm btn-ghost" href="#lista" id="toDrafts">📝 ${drafts} bozz${drafts === 1 ? 'a' : 'e'} da approvare</a>` : ''}
    <div class="seg"><button data-mode="month" class="${isMonth ? 'on' : ''}">Mese</button><button data-mode="week" class="${!isMonth ? 'on' : ''}">Settimana</button></div>
    <button class="btn btn-primary" id="newPost">${ICON.plus} Nuovo post</button>`;
  $('#prev').onclick = () => { S.cursor = isMonth ? shiftMonth(cur, -1) : addDays(cur, -7); renderCalendar(); };
  $('#next').onclick = () => { S.cursor = isMonth ? shiftMonth(cur, 1) : addDays(cur, 7); renderCalendar(); };
  $('#today').onclick = () => { S.cursor = todayYmd(); renderCalendar(); };
  $('#newPost').onclick = () => { location.hash = `nuovo/${todayYmd()}`; };
  $('#toDrafts')?.addEventListener('click', () => { S.listFilter = 'draft'; });
  $$('.seg button').forEach((b) => b.onclick = () => { S.mode = b.dataset.mode; localStorage.setItem('ffs_mode', S.mode); renderCalendar(); });

  const byDay = {};
  for (const p of S.posts) { const d = postDay(p); if (d) (byDay[d] ||= []).push(p); }
  for (const d in byDay) byDay[d].sort((a, b) => (a.scheduled_at > b.scheduled_at ? 1 : -1));
  const today = todayYmd();

  if (isMonth) {
    const first = cur.slice(0, 8) + '01';
    const start = addDays(first, -weekday(first));
    const month = cur.slice(5, 7);
    const cells = [];
    let d = start;
    do {
      for (let i = 0; i < 7; i++) { cells.push(d); d = addDays(d, 1); }
    } while (d.slice(5, 7) === month);
    $('#content').innerHTML = `<div class="cal">
      <div class="cal-head">${['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].map((x) => `<div>${x}</div>`).join('')}</div>
      <div class="cal-grid">${cells.map((day) => {
        const list = byDay[day] || [];
        const shown = list.slice(0, 4);
        return `<div class="day ${day.slice(5, 7) !== month ? 'other' : ''} ${weekday(day) > 4 ? 'weekend' : ''} ${day === today ? 'today' : ''} ${day < today ? 'past' : ''}" data-day="${day}">
          <div class="day-top"><span class="day-num">${Number(day.slice(8))}</span><button class="day-add" data-add="${day}" title="Nuovo post">+</button></div>
          ${shown.map(cardHtml).join('')}
          ${list.length > shown.length ? `<span class="more" data-week="${day}">+${list.length - shown.length} altri</span>` : ''}
        </div>`;
      }).join('')}</div></div>`;
  } else {
    const start = addDays(cur, -weekday(cur));
    const days = [...Array(7)].map((_, i) => addDays(start, i));
    $('#content').innerHTML = `<div class="week">${days.map((day) => `
      <div class="wcol ${day === today ? 'today' : ''}" data-day="${day}">
        <div class="wcol-head"><span>${fmt(day, { weekday: 'long' })}</span><b>${Number(day.slice(8))}</b></div>
        <div class="wcol-body">${(byDay[day] || []).map(wcardHtml).join('')}
          <button class="wadd" data-add="${day}">+ Aggiungi</button></div>
      </div>`).join('')}</div>`;
  }
  bindCalendar();
}
function shiftMonth(ymd, n) {
  const [y, m] = ymd.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return dateToYmd(d);
}
function cardHtml(p) {
  return `<div class="post-card st-${p.status}" data-id="${p.id}" draggable="${['draft', 'scheduled', 'failed'].includes(p.status)}" title="${esc(postTitle(p))} · ${ST_LABEL[p.status]}">
    ${thumbHtml(p)}
    <div class="meta"><span class="time">${postTime(p)} ${chBadges(enabledCh(p))}</span><span class="ttl">${esc(postTitle(p))}</span></div>
  </div>`;
}
function wcardHtml(p) {
  return `<div class="wcard st-${p.status}" data-id="${p.id}" draggable="${['draft', 'scheduled', 'failed'].includes(p.status)}">
    ${thumbHtml(p, 'wimg')}
    <div class="wbody"><div class="wtime"><span>${postTime(p)}</span>${chBadges(enabledCh(p))}</div>
    <div class="wttl">${esc(postTitle(p))}</div>${pill(p.status)}</div>
  </div>`;
}
function bindCalendar() {
  $$('[data-id]', $('#content')).forEach((el) => {
    el.onclick = () => { location.hash = `post/${el.dataset.id}`; };
    el.ondragstart = (e) => { e.dataTransfer.setData('text/plain', el.dataset.id); e.dataTransfer.effectAllowed = 'move'; };
  });
  $$('[data-add]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); location.hash = `nuovo/${b.dataset.add}`; });
  $$('[data-week]').forEach((b) => b.onclick = () => { S.cursor = b.dataset.week; S.mode = 'week'; renderCalendar(); });
  $$('[data-day]').forEach((cell) => {
    cell.ondragover = (e) => { e.preventDefault(); cell.classList.add('drop'); };
    cell.ondragleave = () => cell.classList.remove('drop');
    cell.ondrop = async (e) => {
      e.preventDefault(); cell.classList.remove('drop');
      const id = Number(e.dataTransfer.getData('text/plain'));
      const p = S.posts.find((x) => x.id === id);
      if (!p || postDay(p) === cell.dataset.day) return;
      try {
        await api(`/api/posts/${id}`, { method: 'PUT', body: JSON.stringify({ scheduled_at: localToIso(cell.dataset.day, postTime(p)) }) });
        await reloadPosts(); renderCalendar();
        toast(`Spostato a ${fmt(cell.dataset.day, { weekday: 'long', day: 'numeric', month: 'long' })}`, 'ok');
      } catch (err) { toast(err.message, 'err'); }
    };
  });
}

// ---------------- lista ----------------
function renderList() {
  const f = S.listFilter;
  $('#topbar').innerHTML = `<h1>Lista post</h1><div class="spacer"></div>
    <div class="seg">${[['upcoming', 'In arrivo'], ['draft', 'Bozze'], ['published', 'Pubblicati'], ['problems', 'Errori'], ['all', 'Tutti']].map(([k, l]) => `<button data-f="${k}" class="${f === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <button class="btn btn-primary" id="newPost">${ICON.plus} Nuovo post</button>`;
  $$('[data-f]').forEach((b) => b.onclick = () => { S.listFilter = b.dataset.f; renderList(); });
  $('#newPost').onclick = () => { location.hash = `nuovo/${todayYmd()}`; };
  const now = new Date().toISOString();
  let list = S.posts.slice();
  if (f === 'upcoming') list = list.filter((p) => ['scheduled', 'draft', 'publishing'].includes(p.status) && (!p.scheduled_at || p.scheduled_at >= now.slice(0, 10)));
  if (f === 'draft') list = list.filter((p) => p.status === 'draft');
  if (f === 'published') list = list.filter((p) => ['published', 'partial'].includes(p.status)).reverse();
  if (f === 'problems') list = list.filter((p) => ['failed', 'partial'].includes(p.status));
  if (!list.length) { $('#content').innerHTML = `<div class="empty"><b>Niente qui</b>Nessun post in questa vista.</div>`; return; }
  const groups = {};
  for (const p of list) (groups[postDay(p) || 'Senza data'] ||= []).push(p);
  const today = todayYmd();
  $('#content').innerHTML = Object.entries(groups).map(([day, ps]) => `
    <div class="list-day"><h3 class="${day === today ? 'today' : ''}">${day === 'Senza data' ? day : (day === today ? 'Oggi · ' : '') + fmt(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3>
    ${ps.map((p) => `<div class="row" data-id="${p.id}">
      <span class="t">${postTime(p)}</span>${thumbHtml(p)}
      <div class="txt"><b>${esc(postTitle(p))}</b><span>${esc(p.series ? `Serie: ${p.series}` : (p.channels[enabledCh(p)[0]]?.text || '').slice(0, 140))}</span></div>
      ${chBadges(enabledCh(p), true)}${pill(p.status)}
    </div>`).join('')}</div>`).join('');
  $$('.row').forEach((r) => r.onclick = () => { location.hash = `post/${r.dataset.id}`; });
}

// ---------------- media ----------------
function mediaThumb(m) {
  if (m.kind === 'image') return `<div class="mimg" style="background-image:url('${m.url}')"></div>`;
  if (m.kind === 'video') return `<div class="mimg"><video src="${m.url}#t=0.5" muted preload="metadata"></video></div>`;
  return `<div class="mimg"><div class="pdf-ph">${ICON.pdf}PDF</div></div>`;
}
function fmtSize(b) { return b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`; }
function renderMedia() {
  $('#topbar').innerHTML = `<h1>Libreria media</h1><div class="spacer"></div><span class="muted">${S.media.length} file</span>`;
  $('#content').innerHTML = `${dropzoneHtml()}
    <div class="media-grid">${S.media.map((m) => `<div class="mtile" data-mid="${m.id}" title="${esc(m.name)}">
      ${mediaThumb(m)}<div class="mname"><span class="kind ${m.kind}">${m.kind === 'image' ? 'img' : m.kind}</span>${esc(m.name)}</div>
      <button class="btn btn-icon btn-sm del" data-del="${m.id}" title="Elimina">${ICON.trash}</button></div>`).join('')}</div>`;
  bindDropzone($('#content'), async () => { S.media = await api('/api/media'); renderMedia(); });
  $$('.mtile').forEach((t) => t.onclick = () => window.open(S.media.find((m) => m.id === t.dataset.mid).url, '_blank'));
  $$('[data-del]').forEach((b) => b.onclick = async (e) => {
    e.stopPropagation();
    if (!confirm('Eliminare questo file dalla libreria?')) return;
    try { await api(`/api/media/${b.dataset.del}`, { method: 'DELETE' }); S.media = S.media.filter((m) => m.id !== b.dataset.del); renderMedia(); toast('File eliminato'); } catch (err) { toast(err.message, 'err'); }
  });
}
function dropzoneHtml() {
  return `<div class="dropzone" data-dz><b>Trascina qui i file</b> oppure clicca per sceglierli<br><span style="font-size:12px">JPG, PNG, WEBP (convertite in JPG per Instagram) · MP4/MOV · PDF per LinkedIn</span>
    <input type="file" multiple hidden accept="image/*,video/mp4,video/quicktime,application/pdf"><div class="progress hidden"><i></i></div></div>`;
}
function bindDropzone(root, after) {
  const dz = $('[data-dz]', root);
  const input = $('input', dz);
  dz.onclick = () => input.click();
  input.onchange = () => uploadFiles([...input.files], dz, after);
  dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('over'); };
  dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('over'); uploadFiles([...e.dataTransfer.files], dz, after); };
}
async function toJpeg(file) {
  if (!file.type.startsWith('image/') || file.type === 'image/jpeg') return file;
  const img = await createImageBitmap(file);
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.93));
  return new File([blob], file.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg', { type: 'image/jpeg' });
}
function uploadOne(file, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/media');
    x.setRequestHeader('X-Filename', encodeURIComponent(file.name));
    x.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch {} x.status < 300 ? resolve(d) : reject(new Error(d.error || `Errore ${x.status}`)); };
    x.onerror = () => reject(new Error('Upload interrotto'));
    x.send(file);
  });
}
async function uploadFiles(files, dz, after) {
  if (!files.length) return;
  const bar = $('.progress', dz); const fill = $('i', bar);
  bar.classList.remove('hidden');
  const done = [];
  for (let i = 0; i < files.length; i++) {
    try {
      const f = await toJpeg(files[i]);
      const m = await uploadOne(f, (r) => { fill.style.width = `${((i + r) / files.length) * 100}%`; });
      done.push(m);
    } catch (err) { toast(`${files[i].name}: ${err.message}`, 'err'); }
  }
  fill.style.width = '100%';
  setTimeout(() => { bar.classList.add('hidden'); fill.style.width = '0'; }, 500);
  if (done.length) toast(`${done.length} file caricat${done.length === 1 ? 'o' : 'i'}`, 'ok');
  S.media = [...done, ...S.media];
  after && after(done);
}

// ---------------- statistiche ----------------
const MET_LABEL = { views: 'Visualizzazioni', reach: 'Copertura', likes: 'Like', comments: 'Commenti', replies: 'Risposte', shares: 'Condivisioni', saved: 'Salvataggi', reposts: 'Repost', quotes: 'Citazioni', total_interactions: 'Interazioni' };
const CH_COLOR = { instagram: '#E1306C', threads: '#16161A', linkedin: '#0A66C2', youtube: '#FF0033' };
function interactions(m) { if (!m || m.error) return 0; return (m.likes || 0) + (m.reactions || 0) + (m.comments || 0) + (m.replies || 0) + (m.shares || 0) + (m.saved || 0) + (m.saves || 0) + (m.sends || 0) + (m.reposts || 0) + (m.quotes || 0); }
function viewsOf(m) { return m && !m.error ? (m.views || m.impressions || m.reach || 0) : 0; }
const nf = (n) => new Intl.NumberFormat('it-IT').format(Math.round(n || 0));
const pct = (n) => `${(n * 100).toFixed(1).replace('.', ',')}%`;
let charts = [];
function killCharts() { charts.forEach((c) => c.destroy()); charts = []; }
S.statsDays = S.statsDays || 30; S.statsCh = S.statsCh || 'all'; S.statsSort = S.statsSort || 'inter';

async function renderStats() {
  $('#topbar').innerHTML = `<h1>Statistiche</h1><div class="spacer"></div>
    <div class="seg">${[['all', 'Tutti'], ['linkedin', 'LinkedIn'], ['instagram', 'Instagram'], ['threads', 'Threads'], ['youtube', 'YouTube'], ['tiktok', 'TikTok']].map(([k, l]) => `<button data-sc="${k}" class="${S.statsCh === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="seg">${[[7, '7 giorni'], [30, '30 giorni'], [90, '90 giorni']].map(([k, l]) => `<button data-sd="${k}" class="${S.statsDays === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <button class="btn" id="statsRefresh">↻ Aggiorna ora</button>`;
  $$('[data-sc]').forEach((b) => b.onclick = () => { S.statsCh = b.dataset.sc; renderStats(); });
  $$('[data-sd]').forEach((b) => b.onclick = () => { S.statsDays = Number(b.dataset.sd); renderStats(); });
  $('#statsRefresh').onclick = async (e) => { e.currentTarget.disabled = true; e.currentTarget.textContent = 'Aggiorno…'; try { await api('/api/stats/refresh', { method: 'POST' }); toast('Statistiche aggiornate', 'ok'); } catch (err) { toast(err.message, 'err'); } renderStats(); };
  killCharts();
  if (S.statsCh === 'youtube') return renderYouTubeStats();
  if (S.statsCh === 'tiktok') return renderTikTokStats();
  $('#content').innerHTML = '<div class="empty">Carico le statistiche…</div>';
  const [d, liRem] = await Promise.all([api(`/api/stats?days=${S.statsDays}`), api('/api/linkedin/reminders')]);
  S.liReminders = liRem;
  const chs = S.statsCh === 'all' ? ['linkedin', 'instagram', 'threads'] : [S.statsCh];
  const rows = d.posts.map((p) => {
    const r = { p, views: 0, inter: 0, likes: 0, comments: 0, shares: 0, saved: 0, fol: 0, byCh: {} };
    for (const c of chs) {
      const m = p.channels[c]?.metrics; if (!m) continue;
      r.byCh[c] = interactions(m);
      r.views += viewsOf(m); r.inter += interactions(m); r.likes += (m.likes || 0) + (m.reactions || 0);
      r.comments += (m.comments || 0) + (m.replies || 0); r.shares += (m.shares || 0) + (m.reposts || 0) + (m.quotes || 0) + (m.sends || 0); r.saved += (m.saved || 0) + (m.saves || 0); r.fol += m.followers_gained || 0;
    }
    r.er = r.views ? r.inter / r.views : 0;
    // persone nuove: LinkedIn = impressioni fuori rete, Instagram = non follower raggiunti (se Meta lo fornisce)
    r.newp = 0; r.newBase = 0; r.newCh = {};
    const li = chs.includes('linkedin') && p.channels.linkedin?.metrics;
    if (li && li.out_network_pct != null && li.impressions) { const n = Math.round(li.impressions * li.out_network_pct / 100); r.newCh.linkedin = n; r.newp += n; r.newBase += li.impressions; }
    const ig = chs.includes('instagram') && p.channels.instagram?.metrics;
    if (ig && ig.reach_non_followers != null) { r.newCh.instagram = ig.reach_non_followers; r.newp += ig.reach_non_followers; r.newBase += (ig.reach_non_followers + (ig.reach_followers || 0)); }
    r.outPct = r.newBase ? r.newp / r.newBase : null;
    return r;
  });
  if (!rows.length && !d.followers.length && !liRem.length) {
    $('#content').innerHTML = `<div class="empty"><b>Ancora nessun dato</b>Le statistiche compaiono dopo la prima pubblicazione. Si aggiornano da sole: ogni ora per le prime 8 ore, ogni 3 ore fino a 24, ogni 6 ore fino a 3 giorni, poi una volta al giorno.</div>`;
    return;
  }
  const T = rows.reduce((a, r) => ({ views: a.views + r.views, inter: a.inter + r.inter, comments: a.comments + r.comments, value: a.value + r.saved + r.shares }), { views: 0, inter: 0, comments: 0, value: 0 });
  const top = rows.slice().sort((a, b) => b.inter - a.inter);
  const withNew = rows.filter((r) => r.outPct != null);
  const NW = withNew.reduce((a, r) => ({ n: a.n + r.newp, b: a.b + r.newBase }), { n: 0, b: 0 });
  const topNew = withNew.slice().sort((a, b) => b.newp - a.newp);
  const igSplit = (d.reach_split || []).filter((x) => x.channel === 'instagram' && chs.includes('instagram'));
  const IGS = igSplit.reduce((a, x) => ({ f: a.f + (x.followers || 0), n: a.n + (x.non_followers || 0) }), { f: 0, n: 0 });
  const bySeries = {};
  for (const r of rows) { const k = r.p.series || 'Senza serie'; (bySeries[k] ||= []).push(r); }
  const seriesArr = Object.entries(bySeries).map(([k, rs]) => ({ k, n: rs.length, avg: rs.reduce((s, r) => s + r.inter, 0) / rs.length, er: rs.reduce((s, r) => s + r.er, 0) / rs.length })).sort((a, b) => b.avg - a.avg);
  const wd = [...Array(7)].map(() => ({ s: 0, n: 0 }));
  const hr = {};
  for (const r of rows) {
    const l = isoToLocal(r.p.published_at || r.p.scheduled_at);
    const w = weekday(l.date); wd[w].s += r.inter; wd[w].n++;
    const h = l.time.slice(0, 2); (hr[h] ||= { s: 0, n: 0 }); hr[h].s += r.inter; hr[h].n++;
  }
  const bestDay = wd.map((x, i) => ({ i, avg: x.n ? x.s / x.n : -1 })).sort((a, b) => b.avg - a.avg)[0];
  const DAYS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
  const bestHour = Object.entries(hr).map(([h, x]) => ({ h, avg: x.s / x.n })).sort((a, b) => b.avg - a.avg)[0];

  $('#content').innerHTML = `
    ${liTodoHtml(d)}
    ${newPeopleHtml(NW, withNew, topNew, IGS, igSplit, chs)}
    <div class="kpis">
      <div class="kpi"><span>👁 Visualizzazioni</span><b>${nf(T.views)}</b><small>${rows.length} post</small></div>
      <div class="kpi"><span>❤️ Interazioni</span><b>${nf(T.inter)}</b><small>like, commenti, condivisioni, salvataggi</small></div>
      <div class="kpi"><span>📈 Tasso di interazione</span><b>${T.views ? pct(T.inter / T.views) : '–'}</b><small>interazioni / visualizzazioni</small></div>
      <div class="kpi"><span>💾 Salvataggi + condivisioni</span><b>${nf(T.value)}</b><small>il segnale di valore più forte</small></div>
      <div class="kpi"><span>💬 Commenti</span><b>${nf(T.comments)}</b><small>commenti e risposte</small></div>
    </div>
    ${rows.length ? `<div class="insights">
      <div class="insight"><span>Post migliore</span><b>${esc(postTitleStats(top[0].p))}</b><small>${nf(top[0].inter)} interazioni · ${nf(top[0].views)} visualizzazioni</small></div>
      <div class="insight"><span>Serie che funziona meglio</span><b>${esc(seriesArr[0].k)}</b><small>media ${nf(seriesArr[0].avg)} interazioni a post (${seriesArr[0].n} post)</small></div>
      <div class="insight"><span>Momento migliore</span><b>${bestDay.avg >= 0 ? DAYS[bestDay.i] : '–'}${bestHour ? ` · ore ${bestHour.h}` : ''}</b><small>${rows.length < 8 ? 'servono più post per un dato affidabile' : 'in base alla media interazioni'}</small></div>
    </div>` : ''}
    <div class="charts">
      <div class="chart-card wide"><h3>Crescita follower</h3><p>Nuovi follower dall'inizio del periodo · i triangoli segnano i post pubblicati${followersFormHtml()}</p><div class="chart-box"><canvas id="chFol"></canvas></div><div class="fol-kpis">${folKpis(d)}</div></div>
      ${withNew.length ? '<div class="chart-card wide"><h3>🌍 Persone nuove per post</h3><p>Barre: persone fuori dalla tua rete raggiunte da ogni post · linea: % fuori rete (sopra il 50% il post sta allargando il pubblico)</p><div class="chart-box"><canvas id="chNew"></canvas></div></div>' : ''}
      ${igSplit.some((x) => x.followers || x.non_followers) ? '<div class="chart-card wide"><h3>🌍 Instagram: chi raggiungi ogni giorno</h3><p>Persone raggiunte divise tra follower e non follower</p><div class="chart-box"><canvas id="chIgSplit"></canvas></div></div>' : ''}
      <div class="chart-card wide"><h3>Andamento nel tempo</h3><p>Visualizzazioni e interazioni cumulate di tutti i post del periodo</p><div class="chart-box"><canvas id="chTime"></canvas></div></div>
      ${rows.some((r) => r.p.channels.linkedin?.metrics?.manual) && chs.includes('linkedin') ? '<div class="chart-card wide"><h3>LinkedIn per post</h3><p>Impressioni, utenti raggiunti e follower acquisiti da ogni post</p><div class="chart-box"><canvas id="chLi"></canvas></div></div>' : ''}
      <div class="chart-card"><h3>Classifica post</h3><p>Interazioni per post, divise per canale</p><div class="chart-box tall"><canvas id="chTop"></canvas></div></div>
      <div class="chart-card"><h3>Serie a confronto</h3><p>Media interazioni per post e tasso di interazione</p><div class="chart-box tall"><canvas id="chSeries"></canvas></div></div>
      <div class="chart-card wide"><h3>Giorno della settimana</h3><p>Media interazioni dei post pubblicati in ciascun giorno</p><div class="chart-box"><canvas id="chDay"></canvas></div></div>
    </div>
    <h3 style="margin:8px 0 10px">Tutti i post</h3>
    <table class="stats"><thead><tr><th></th><th data-sort="title">Post</th><th data-sort="date">Data</th><th class="num" data-sort="views">Visual.</th><th class="num" data-sort="likes">Like</th><th class="num" data-sort="comments">Commenti</th><th class="num" data-sort="shares">Condiv.</th><th class="num" data-sort="saved">Salvati</th><th class="num" data-sort="inter">Interaz.</th><th class="num" data-sort="newp" title="Persone fuori dalla tua rete raggiunte (LinkedIn: impressioni fuori rete · Instagram: non follower)">🌍 Fuori rete</th><th class="num" data-sort="fol" title="Follower acquisiti dal post (LinkedIn)">Follower +</th><th class="num" data-sort="er">Tasso</th><th>Link</th></tr></thead>
    <tbody id="statsBody"></tbody></table>`;
  const drawTable = () => {
    const k = S.statsSort;
    const sorted = rows.slice().sort((a, b) => k === 'title' ? postTitleStats(a.p).localeCompare(postTitleStats(b.p)) : k === 'date' ? (b.p.published_at || '').localeCompare(a.p.published_at || '') : (b[k] || 0) - (a[k] || 0));
    $('#statsBody').innerHTML = sorted.map((r) => `<tr data-pid="${r.p.id}">
      <td><div class="tthumb" style="${r.p.cover?.kind === 'image' ? `background-image:url('${r.p.cover.url}')` : ''}"></div></td>
      <td><b>${esc(postTitleStats(r.p))}</b><br><span class="muted" style="font-size:12px">${esc(r.p.series || '')}</span></td>
      <td>${r.p.published_at ? fmt(isoToLocal(r.p.published_at).date, { day: 'numeric', month: 'short' }) : ''}</td>
      <td class="num">${nf(r.views)}</td><td class="num">${nf(r.likes)}</td><td class="num">${nf(r.comments)}</td><td class="num">${nf(r.shares)}</td><td class="num">${nf(r.saved)}</td><td class="num"><b>${nf(r.inter)}</b></td><td class="num">${r.outPct != null ? `<b class="${r.outPct >= 0.5 ? 'good' : r.outPct < 0.25 ? 'bad' : ''}">${pct(r.outPct)}</b><br><span class="muted" style="font-size:11.5px">${nf(r.newp)} persone</span>` : '–'}</td><td class="num">${r.fol ? `+${nf(r.fol)}` : '–'}</td><td class="num">${r.views ? pct(r.er) : '–'}</td>
      <td>${['linkedin', 'instagram', 'threads'].filter((c) => r.p.channels[c]?.url).map((c) => `<a href="${esc(r.p.channels[c].url)}" target="_blank" title="${CH_NAME[c]}" class="ch ch-${c}" onclick="event.stopPropagation()">${ICON[c]}</a>`).join(' ')}</td></tr>`).join('');
    $$('#statsBody tr').forEach((tr) => tr.onclick = () => { location.hash = `post/${tr.dataset.pid}`; });
  };
  $$('th[data-sort]').forEach((th) => th.onclick = () => { S.statsSort = th.dataset.sort; drawTable(); });
  drawTable();

  bindLiTodo(); bindFollowersForm();
  if (!window.Chart) return;
  Chart.defaults.font.family = 'Inter, sans-serif'; Chart.defaults.color = '#74747D'; Chart.defaults.borderColor = '#EFEDE8';
  // andamento: per ogni giorno, somma dell'ultimo valore noto di ogni post/canale
  const days = []; const start = addDays(todayYmd(), -(S.statsDays - 1));
  for (let i = 0; i < S.statsDays; i++) days.push(addDays(start, i));
  const hist = d.history.filter((h) => chs.includes(h.channel));
  const viewsSeries = []; const interSeries = [];
  for (const day of days) {
    const end = localToIso(addDays(day, 1), '00:00');
    const last = {};
    for (const h of hist) if (h.created_at < end) last[`${h.post_id}|${h.channel}`] = h.data;
    let v = 0, it = 0; for (const m of Object.values(last)) { v += viewsOf(m); it += interactions(m); }
    viewsSeries.push(v); interSeries.push(it);
  }
  // follower
  const folCh = ['linkedin', 'instagram', 'threads'].filter((c) => d.followers.some((f) => f.channel === c));
  const folSets = folCh.map((c) => {
    const map = Object.fromEntries(d.followers.filter((f) => f.channel === c).map((f) => [f.date, f.count]));
    let last = null;
    const abs = days.map((x) => (map[x] != null ? (last = map[x]) : last));
    const base = abs.find((v) => v != null);
    return { label: CH_NAME[c], abs, data: abs.map((v) => (v == null ? null : v - base)), borderColor: CH_COLOR[c], backgroundColor: CH_COLOR[c], tension: .3, pointRadius: 0, spanGaps: true };
  });
  const pubByDay = {};
  for (const r of rows) { const dd = isoToLocal(r.p.published_at || r.p.scheduled_at).date; (pubByDay[dd] ||= []).push(postTitleStats(r.p)); }
  const folTop = Math.max(1, ...folSets.flatMap((s) => s.data.filter((v) => v != null)));
  folSets.push({ type: 'scatter', label: 'Post pubblicati', data: days.map((x, i) => (pubByDay[x] ? { x: i, y: folTop } : null)).filter(Boolean), pointStyle: 'triangle', pointRadius: 7, backgroundColor: '#16161A', borderColor: '#16161A', showLine: false, parsing: false, xAxisID: 'x' });
  charts.push(new Chart($('#chFol'), {
    type: 'line',
    data: { labels: days.map((x) => fmt(x, { day: 'numeric', month: 'short' })), datasets: folSets },
    options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => (c.dataset.type === 'scatter' ? `📌 ${(pubByDay[days[c.raw.x]] || []).join(' · ')}` : `${c.dataset.label}: ${c.raw >= 0 ? '+' : ''}${nf(c.raw)} (totale ${nf(c.dataset.abs[c.dataIndex])})`) } } },
      scales: { y: { beginAtZero: true, title: { display: true, text: 'Nuovi follower' } }, x: { grid: { display: false } } } },
  }));
  charts.push(new Chart($('#chTime'), {
    type: 'line',
    data: { labels: days.map((x) => fmt(x, { day: 'numeric', month: 'short' })), datasets: [
      { label: 'Visualizzazioni', data: viewsSeries, borderColor: '#3D63FF', backgroundColor: 'rgba(61,99,255,.08)', fill: true, tension: .35, pointRadius: 0, yAxisID: 'y' },
      { label: 'Interazioni', data: interSeries, borderColor: '#E1306C', backgroundColor: 'transparent', tension: .35, pointRadius: 0, yAxisID: 'y1' },
    ] },
    options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' } },
      scales: { y: { beginAtZero: true, title: { display: true, text: 'Visualizzazioni' } }, y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, title: { display: true, text: 'Interazioni' } }, x: { grid: { display: false } } } },
  }));
  if ($('#chLi')) {
    const li = rows.filter((r) => r.p.channels.linkedin?.metrics?.manual).sort((a, b) => (a.p.published_at || '').localeCompare(b.p.published_at || ''));
    const M = (r) => r.p.channels.linkedin.metrics;
    charts.push(new Chart($('#chLi'), {
      data: { labels: li.map((r) => postTitleStats(r.p).slice(0, 28)), datasets: [
        { type: 'bar', label: 'Impressioni', data: li.map((r) => M(r).impressions || 0), backgroundColor: '#0A66C2', borderRadius: 6, yAxisID: 'y' },
        { type: 'bar', label: 'Utenti raggiunti', data: li.map((r) => M(r).reached || 0), backgroundColor: '#7FB2E5', borderRadius: 6, yAxisID: 'y' },
        { type: 'line', label: 'Follower acquisiti', data: li.map((r) => M(r).followers_gained || 0), borderColor: '#13A15B', backgroundColor: '#13A15B', yAxisID: 'y1', tension: .3 },
      ] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true }, y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, ticks: { precision: 0 } }, x: { grid: { display: false } } } },
    }));
  }
  if ($('#chNew')) {
    const nr = withNew.slice().sort((a, b) => (a.p.published_at || '').localeCompare(b.p.published_at || ''));
    const nch = ['linkedin', 'instagram'].filter((c) => nr.some((r) => r.newCh[c] != null));
    charts.push(new Chart($('#chNew'), {
      data: { labels: nr.map((r) => postTitleStats(r.p).slice(0, 28)), datasets: [
        ...nch.map((c) => ({ type: 'bar', label: `${CH_NAME[c]} · persone fuori rete`, data: nr.map((r) => r.newCh[c] || 0), backgroundColor: CH_COLOR[c], borderRadius: 6, stack: 'n', yAxisID: 'y' })),
        { type: 'line', label: '% fuori rete', data: nr.map((r) => Math.round(r.outPct * 100)), borderColor: '#13A15B', backgroundColor: '#13A15B', yAxisID: 'y1', tension: .3 },
      ] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { stacked: true, beginAtZero: true }, y1: { min: 0, max: 100, position: 'right', grid: { drawOnChartArea: false }, ticks: { callback: (v) => `${v}%` } }, x: { stacked: true, grid: { display: false } } } },
    }));
  }
  if ($('#chIgSplit')) {
    charts.push(new Chart($('#chIgSplit'), {
      type: 'bar',
      data: { labels: igSplit.map((x) => fmt(x.date, { day: 'numeric', month: 'short' })), datasets: [
        { label: 'Non follower (persone nuove)', data: igSplit.map((x) => x.non_followers || 0), backgroundColor: '#13A15B', borderRadius: 4 },
        { label: 'Follower', data: igSplit.map((x) => x.followers || 0), backgroundColor: '#D9D6CE', borderRadius: 4 },
      ] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { footer: (it) => { const x = igSplit[it[0].dataIndex]; const t = (x.followers || 0) + (x.non_followers || 0); return t ? `${Math.round((x.non_followers || 0) / t * 100)}% persone nuove` : ''; } } } }, scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true } } },
    }));
  }
  const top10 = top.slice(0, 10);
  charts.push(new Chart($('#chTop'), {
    type: 'bar',
    data: { labels: top10.map((r) => postTitleStats(r.p).slice(0, 34)), datasets: chs.map((c) => ({ label: CH_NAME[c], data: top10.map((r) => r.byCh[c] || 0), backgroundColor: CH_COLOR[c], borderRadius: 4 })) },
    options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true, beginAtZero: true }, y: { stacked: true, grid: { display: false } } } },
  }));
  charts.push(new Chart($('#chSeries'), {
    type: 'bar',
    data: { labels: seriesArr.map((s) => s.k), datasets: [
      { label: 'Media interazioni', data: seriesArr.map((s) => Math.round(s.avg)), backgroundColor: '#3D63FF', borderRadius: 6, yAxisID: 'y' },
      { label: 'Tasso di interazione %', data: seriesArr.map((s) => +(s.er * 100).toFixed(2)), backgroundColor: '#F2B84B', borderRadius: 6, yAxisID: 'y1' },
    ] },
    options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true }, y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false } }, x: { grid: { display: false } } } },
  }));
  charts.push(new Chart($('#chDay'), {
    type: 'bar',
    data: { labels: DAYS, datasets: [{ label: 'Media interazioni', data: wd.map((x) => (x.n ? Math.round(x.s / x.n) : 0)), backgroundColor: wd.map((x, i) => (i === bestDay.i && x.n ? '#13A15B' : '#D9D6CE')), borderRadius: 6 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { afterLabel: (c) => `${wd[c.dataIndex].n} post` } } }, scales: { y: { beginAtZero: true }, x: { grid: { display: false } } } },
  }));
}
// ---------------- YouTube (solo lettura) ----------------
const ytDur = (s) => s == null ? '–' : s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${Math.round(s)} s`;
async function renderYouTubeStats() {
  $('#content').innerHTML = '<div class="empty">Carico YouTube…</div>';
  const d = await api(`/api/youtube?days=${S.statsDays}`);
  if (!d.connected) { $('#content').innerHTML = '<div class="empty"><b>YouTube non è collegato</b>Vai in Connessioni → YouTube, inserisci le credenziali di Google e collega il canale. Servono solo per leggere le statistiche: i video li carichi tu in YouTube Studio.</div>'; return; }
  const all = d.videos;
  const pub = all.filter((v) => v.privacy === 'public');
  const sched = all.filter((v) => v.privacy !== 'public' && v.publish_at);
  const withA = pub.filter((v) => v.analytics);
  const sum = (arr, f) => arr.reduce((a, v) => a + (f(v) || 0), 0);
  const views = sum(pub, (v) => v.views);
  const subs = sum(withA, (v) => (v.analytics.subscribersGained || 0) - (v.analytics.subscribersLost || 0));
  const avgPct = withA.length ? sum(withA, (v) => v.analytics.averageViewPercentage * (v.analytics.views || 0)) / Math.max(1, sum(withA, (v) => v.analytics.views)) : null;
  const vs = sum(withA, (v) => v.analytics.views_subscribed), vu = sum(withA, (v) => v.analytics.views_unsubscribed);
  const unsub = vs + vu ? vu / (vs + vu) : null;
  const fol = d.followers; const folNow = fol.length ? fol[fol.length - 1].count : null; const folDelta = fol.length > 1 ? folNow - fol[0].count : null;
  S.ytSort = S.ytSort || 'date';
  const key = { date: (v) => v.published_at || '', views: (v) => v.views, pct: (v) => v.analytics?.averageViewPercentage ?? -1, unsub: (v) => v.analytics?.unsub_pct ?? -1, subs: (v) => (v.analytics?.subscribersGained ?? -1), likes: (v) => v.likes }[S.ytSort];
  const rows = pub.slice().sort((a, b) => (key(b) > key(a) ? 1 : key(b) < key(a) ? -1 : 0));
  const good = (x, g, b) => x == null ? '' : x >= g ? 'good' : x < b ? 'bad' : '';
  $('#content').innerHTML = `<div class="stats">
    <div class="newp">
      <div class="newp-main"><span>▶️ YouTube · spettatori non iscritti</span><b class="${good(unsub, .5, .25)}">${unsub != null ? pct(unsub) : '–'}</b><small>${unsub != null ? `${nf(vu)} visualizzazioni da persone nuove su ${nf(vs + vu)}` : 'Arriva con gli analytics, di solito 1-2 giorni dopo l\'uscita'}</small></div>
      <div class="newp-main"><span>⏱ Percentuale media vista</span><b class="${good(avgPct, 80, 50)}">${avgPct != null ? `${Math.round(avgPct)}%` : '–'}</b><small>Per uno Short buono sopra l'80%; sopra il 100% vuol dire che lo riguardano</small></div>
    </div>
    <div class="kpis">
      <div class="kpi"><span>Iscritti</span><b>${folNow != null ? nf(folNow) : '–'}</b><small>${folDelta != null ? `${folDelta >= 0 ? '+' : ''}${nf(folDelta)} nel periodo` : ''}</small></div>
      <div class="kpi"><span>Video usciti</span><b>${pub.length}</b><small>${sched.length ? `${sched.length} programmati` : 'nel periodo'}</small></div>
      <div class="kpi"><span>Visualizzazioni</span><b>${nf(views)}</b><small>${pub.length ? `${nf(Math.round(views / pub.length))} di media a video` : ''}</small></div>
      <div class="kpi"><span>Iscritti dai video</span><b>${subs >= 0 ? '+' : ''}${nf(subs)}</b><small>guadagnati meno persi</small></div>
    </div>
    ${pub.length ? `<div class="chart-card wide"><h3>Visualizzazioni per video</h3><p>Barre: visualizzazioni · linea: percentuale media vista</p><div class="chart-box"><canvas id="chYt"></canvas></div></div>` : ''}
    ${sched.length ? `<div class="chart-card wide"><h3>Programmati</h3><div class="yt-list">${sched.sort((a, b) => a.publish_at.localeCompare(b.publish_at)).map((v) => `<div class="yt-row"><img src="${esc(v.thumb || '')}" alt=""><b>${esc(v.title)}</b><span class="muted">${fmt(isoToLocal(v.publish_at).date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${isoToLocal(v.publish_at).time}</span></div>`).join('')}</div></div>` : ''}
    <div class="chart-card wide"><h3>Tutti i video</h3>
      <div class="table-wrap"><table class="stats"><thead><tr><th>Video</th>
        ${[['date', 'Uscita'], ['views', 'Visual.'], ['pct', '% vista'], ['unsub', 'Non iscritti'], ['subs', 'Iscritti +'], ['likes', 'Mi piace']].map(([k, l]) => `<th class="num ${S.ytSort === k ? 'sorted' : ''}" data-ys="${k}">${l}</th>`).join('')}<th class="num">Durata media</th></tr></thead>
        <tbody>${rows.map((v) => { const a = v.analytics || {}; return `<tr><td><a href="https://studio.youtube.com/video/${v.id}/analytics" target="_blank" class="yt-cell"><img src="${esc(v.thumb || '')}" alt=""><span>${esc(v.title)}${v.is_short ? ' <em class="muted">Short</em>' : ''}</span></a></td>
          <td class="num">${v.published_at ? fmt(isoToLocal(v.published_at).date, { day: 'numeric', month: 'short' }) + ' ' + isoToLocal(v.published_at).time : '–'}</td>
          <td class="num">${nf(v.views)}</td>
          <td class="num ${good(a.averageViewPercentage, 80, 50)}">${a.averageViewPercentage != null ? Math.round(a.averageViewPercentage) + '%' : '–'}</td>
          <td class="num ${good(a.unsub_pct, 50, 25)}">${a.unsub_pct != null ? a.unsub_pct + '%' : '–'}</td>
          <td class="num">${a.subscribersGained != null ? '+' + nf(a.subscribersGained) : '–'}</td>
          <td class="num">${nf(v.likes)}</td>
          <td class="num">${ytDur(a.averageViewDuration)}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Nessun video uscito nel periodo</td></tr>'}</tbody></table></div>
      <p class="helper">Visualizzazioni e Mi piace sono in tempo reale. Percentuale vista, non iscritti e iscritti arrivano da YouTube Analytics con 1-2 giorni di ritardo.</p>
    </div></div>`;
  $$('[data-ys]').forEach((th) => th.onclick = () => { S.ytSort = th.dataset.ys; renderYouTubeStats(); });
  if ($('#chYt')) {
    const ch = pub.slice().sort((a, b) => (a.published_at || '').localeCompare(b.published_at || ''));
    charts.push(new Chart($('#chYt'), { data: { labels: ch.map((v) => v.title.slice(0, 26)), datasets: [
      { type: 'bar', label: 'Visualizzazioni', data: ch.map((v) => v.views), backgroundColor: '#FF0033', borderRadius: 6, yAxisID: 'y' },
      { type: 'line', label: '% vista', data: ch.map((v) => v.analytics?.averageViewPercentage != null ? Math.round(v.analytics.averageViewPercentage) : null), borderColor: '#13A15B', backgroundColor: '#13A15B', yAxisID: 'y1', tension: .3, spanGaps: true },
    ] }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true }, y1: { min: 0, position: 'right', grid: { drawOnChartArea: false }, ticks: { callback: (x) => `${x}%` } }, x: { grid: { display: false }, ticks: { display: ch.length < 20 } } } } }));
  }
}

// ---------------- TikTok (numeri letti da TikTok Studio) ----------------
async function renderTikTokStats() {
  $('#content').innerHTML = '<div class="empty">Carico TikTok…</div>';
  const d = await api(`/api/tiktok?days=${S.statsDays}`);
  const v = d.videos;
  if (!v.length) { $('#content').innerHTML = '<div class="empty"><b>Nessun dato TikTok ancora</b>TikTok non dà le statistiche via API a questo account: i numeri li legge Claude da TikTok Studio nel browser e li salva qui, di solito due volte a settimana.</div>'; return; }
  const sum = (f) => v.reduce((a, x) => a + (f(x) || 0), 0);
  const wavg = (k) => { const w = v.filter((x) => x[k] != null); const tv = w.reduce((a, x) => a + (x.views || 0), 0); return w.length ? w.reduce((a, x) => a + x[k] * (x.views || 0), 0) / Math.max(1, tv) : null; };
  const fy = wavg('for_you_pct'), full = wavg('full_watch_pct'), nv = wavg('new_viewers_pct');
  const fol = d.followers; const folNow = fol.length ? fol[fol.length - 1].count : null; const folDelta = fol.length > 1 ? folNow - fol[0].count : null;
  const good = (x, g, b) => x == null ? '' : x >= g ? 'good' : x < b ? 'bad' : '';
  S.ttSort = S.ttSort || 'date';
  const key = { date: (x) => x.published_at || '', views: (x) => x.views || 0, full: (x) => x.full_watch_pct ?? -1, fy: (x) => x.for_you_pct ?? -1, fol: (x) => x.followers_gained ?? -1 }[S.ttSort];
  const rows = v.slice().sort((a, b) => (key(b) > key(a) ? 1 : key(b) < key(a) ? -1 : 0));
  const last = v.map((x) => x.read_at).sort().pop();
  $('#content').innerHTML = `<div class="stats">
    <div class="newp">
      <div class="newp-main"><span>🎵 TikTok · visualizzazioni da "Per te"</span><b class="${good(fy, 60, 30)}">${fy != null ? Math.round(fy) + '%' : '–'}</b><small>${nv != null ? `${Math.round(nv)}% di spettatori nuovi · ` : ''}"Per te" vuol dire che TikTok ti mostra a persone che non ti seguono</small></div>
      <div class="newp-main"><span>⏱ Guardato fino alla fine</span><b class="${good(full, 40, 15)}">${full != null ? Math.round(full) + '%' : '–'}</b><small>Media pesata sulle visualizzazioni</small></div>
    </div>
    <div class="kpis">
      <div class="kpi"><span>Follower</span><b>${folNow != null ? nf(folNow) : '–'}</b><small>${folDelta != null ? `${folDelta >= 0 ? '+' : ''}${nf(folDelta)} nel periodo` : ''}</small></div>
      <div class="kpi"><span>Video</span><b>${v.length}</b><small>nel periodo</small></div>
      <div class="kpi"><span>Visualizzazioni</span><b>${nf(sum((x) => x.views))}</b><small>${nf(Math.round(sum((x) => x.views) / v.length))} di media</small></div>
      <div class="kpi"><span>Interazioni</span><b>${nf(sum((x) => (x.likes || 0) + (x.comments || 0) + (x.shares || 0) + (x.saves || 0)))}</b><small>Mi piace, commenti, condivisioni, salvataggi</small></div>
    </div>
    <div class="chart-card wide"><h3>Tutti i video</h3>
      <div class="table-wrap"><table class="stats"><thead><tr><th>Video</th>
        ${[['date', 'Uscita'], ['views', 'Visual.'], ['full', 'Fino alla fine'], ['fy', 'Da Per te'], ['fol', 'Follower +']].map(([k, l]) => `<th class="num ${S.ttSort === k ? 'sorted' : ''}" data-ts="${k}">${l}</th>`).join('')}<th class="num">Tempo medio</th><th class="num">Mi piace</th><th class="num">Comm.</th><th class="num">Cond.</th><th class="num">Salv.</th></tr></thead>
        <tbody>${rows.map((x) => `<tr><td><a href="${esc(x.url)}" target="_blank">${esc(x.title || x.id)}</a></td>
          <td class="num">${x.published_at ? fmt(isoToLocal(x.published_at).date, { day: 'numeric', month: 'short' }) + ' ' + isoToLocal(x.published_at).time : '–'}</td>
          <td class="num">${nf(x.views || 0)}</td>
          <td class="num ${good(x.full_watch_pct, 40, 15)}">${x.full_watch_pct != null ? Math.round(x.full_watch_pct) + '%' : '–'}</td>
          <td class="num ${good(x.for_you_pct, 60, 30)}">${x.for_you_pct != null ? Math.round(x.for_you_pct) + '%' : '–'}</td>
          <td class="num">${x.followers_gained != null ? '+' + nf(x.followers_gained) : '–'}</td>
          <td class="num">${ytDur(x.avg_watch_s)}</td><td class="num">${nf(x.likes || 0)}</td><td class="num">${nf(x.comments || 0)}</td><td class="num">${nf(x.shares || 0)}</td><td class="num">${nf(x.saves || 0)}</td></tr>`).join('')}</tbody></table></div>
      <p class="helper">Numeri letti da TikTok Studio${last ? `, ultimo aggiornamento ${fmt(isoToLocal(last).date, { day: 'numeric', month: 'short' })} alle ${isoToLocal(last).time}` : ''}.</p>
    </div></div>`;
  $$('[data-ts]').forEach((th) => th.onclick = () => { S.ttSort = th.dataset.ts; renderTikTokStats(); });
}

function newPeopleHtml(NW, withNew, topNew, IGS, igSplit, chs) {
  const igTot = IGS.f + IGS.n;
  if (!withNew.length && !igTot) {
    return chs.some((c) => c === 'linkedin' || c === 'instagram') ? `<div class="newp"><div class="newp-main"><span>🌍 Persone nuove raggiunte</span><b>–</b><small>Appena arrivano le statistiche (LinkedIn le legge l'estensione FF Radar) qui vedi quante persone fuori dalla tua rete stai raggiungendo.</small></div></div>` : '';
  }
  const p = NW.b ? NW.n / NW.b : null;
  const verdict = p == null ? '' : p >= 0.5 ? 'Stai allargando il pubblico 👍' : p >= 0.25 ? 'Metà strada: serve più spinta fuori rete' : 'Stai parlando quasi solo alla tua rete';
  return `<div class="newp">
    <div class="newp-main"><span>🌍 LinkedIn · fuori dalla tua rete</span><b class="${p >= 0.5 ? 'good' : p < 0.25 ? 'bad' : ''}">${p != null ? pct(p) : '–'}</b><small>${p != null ? `${nf(NW.n)} persone nuove su ${nf(NW.b)} · ${verdict}` : ''}</small></div>
    ${igTot ? `<div class="newp-main"><span>📸 Instagram · non follower</span><b class="${IGS.n / igTot >= 0.5 ? 'good' : IGS.n / igTot < 0.25 ? 'bad' : ''}">${pct(IGS.n / igTot)}</b><small>${nf(IGS.n)} persone nuove raggiunte nel periodo (somma giornaliera)</small></div>` : ''}
    ${chs.includes('threads') ? '<div class="newp-main off"><span>🧵 Threads · non follower</span><b>n.d.</b><small>Threads non fornisce questo dato: per le persone nuove guarda visualizzazioni e follower acquisiti.</small></div>' : ''}
    ${topNew.length ? `<div class="newp-list"><span>Post che portano più persone nuove</span>${topNew.slice(0, 5).map((r, i) => `<a href="#post/${r.p.id}"><i>${i + 1}</i><b>${esc(postTitleStats(r.p))}</b><em class="${r.outPct >= 0.5 ? 'good' : r.outPct < 0.25 ? 'bad' : ''}">${pct(r.outPct)}</em><small>${nf(r.newp)}</small></a>`).join('')}</div>` : ''}
  </div>`;
}
function postTitleStats(p) { return p.title || `Post #${p.id}`; }
function folKpis(d) {
  return ['linkedin', 'instagram', 'threads'].map((c) => {
    const rows = d.followers.filter((f) => f.channel === c);
    if (!rows.length) return '';
    const first = rows[0].count, last = rows[rows.length - 1].count, diff = last - first;
    return `<div class="fk"><span class="ch ch-${c}">${ICON[c]}</span><b>${nf(last)}</b><small class="${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '+' : ''}${nf(diff)} nel periodo</small></div>`;
  }).join('');
}
function followersFormHtml() {
  return ` · <a href="#" id="folLiOpen">aggiorna follower LinkedIn</a><span id="folLiForm" class="hidden" style="display:inline-flex;gap:6px;margin-left:8px"><input type="number" id="folLiN" placeholder="n. follower" style="width:120px;padding:4px 8px"><button class="btn btn-sm" id="folLiSave">Salva</button></span>`;
}
function bindFollowersForm() {
  $('#folLiOpen')?.addEventListener('click', (e) => { e.preventDefault(); $('#folLiForm').classList.remove('hidden'); $('#folLiN').focus(); });
  $('#folLiSave')?.addEventListener('click', async () => {
    const n = Number($('#folLiN').value); if (!(n >= 0)) return toast('Inserisci un numero', 'err');
    try { await api('/api/followers', { method: 'POST', body: JSON.stringify({ channel: 'linkedin', count: n }) }); toast('Follower LinkedIn salvati', 'ok'); renderStats(); } catch (err) { toast(err.message, 'err'); }
  });
}
const LI_FIELDS = [['impressions', 'Impressioni'], ['reached', 'Raggiunti'], ['reactions', 'Reazioni'], ['comments', 'Commenti'], ['reposts', 'Diffusioni'], ['saves', 'Salvataggi'], ['sends', 'Invii'], ['profile_views', 'Visite profilo'], ['followers_gained', 'Follower +']];
function liPasteHtml(postId) {
  return `<div class="li-paste"><textarea data-lipaste placeholder="📋 Su LinkedIn apri il post → Visualizza statistiche → Cmd+A, Cmd+C → incolla qui (Cmd+V)"></textarea>
    <button class="btn btn-sm btn-primary" data-liimport ${postId ? `data-pid="${postId}"` : ''}>Importa numeri</button></div>`;
}
function liMiniSummary(m) {
  if (!m?.manual) return '<span class="muted">nessun dato</span>';
  return [['impressions', 'impr.'], ['reactions', 'reaz.'], ['comments', 'comm.'], ['followers_gained', 'follower']].map(([k, l]) => `<b>${nf(m[k] || 0)}</b> ${l}`).join(' · ');
}
function liTodoHtml(d) {
  const rem = S.liReminders || [];
  const list = d.posts.filter((p) => p.channels.linkedin?.status === 'published');
  if (!list.length && !rem.length) return '';
  const remPost = Object.fromEntries(rem.filter((r) => r.type === 'post').map((r) => [r.id, r.day]));
  const folRem = rem.find((r) => r.type === 'followers');
  return `<details class="li-todo" ${rem.length ? 'open' : ''}><summary><span class="ch ch-linkedin">${ICON.linkedin}</span> Statistiche LinkedIn ${rem.length ? `<span class="badge" style="margin-left:4px">${rem.length}</span> da aggiornare` : '· tutto aggiornato ✅'}</summary>
    <p class="helper">LinkedIn non le fornisce via API. Copia la pagina "Analisi dei post" e incollala qui: l'app capisce da sola a quale post si riferisce. Aggiornale a 1, 3 e 7 giorni dalla pubblicazione.</p>
    ${liPasteHtml()}
    ${folRem ? `<div class="li-rem">👥 Aggiorna i follower LinkedIn${folRem.last ? ` (ultimo dato: ${fmt(folRem.last, { day: 'numeric', month: 'short' })})` : ''}: <input type="number" id="folLiN2" placeholder="n. follower" style="width:120px;padding:4px 8px"> <button class="btn btn-sm" id="folLiSave2">Salva</button></div>` : ''}
    ${list.map((p) => { const m = p.channels.linkedin.metrics || {}; const day = remPost[p.id]; return `<div class="li-row" data-lipid="${p.id}">
      <div class="t">${esc(postTitleStats(p))}${day ? ` <span class="pill st-partial">giorno ${day}: da aggiornare</span>` : ''}<br><small class="muted">${liMiniSummary(m)}</small></div>
      ${p.channels.linkedin.url ? `<a href="${esc(p.channels.linkedin.url)}" target="_blank" class="btn btn-sm btn-ghost">Apri su LinkedIn ↗</a>` : ''}
      <button class="btn btn-sm" data-liedit>Modifica a mano</button>
      <div class="li-manual hidden">${LI_FIELDS.map(([k, l]) => `<label><span>${l}</span><input type="number" min="0" data-lim="${k}" value="${m[k] ?? ''}"></label>`).join('')}<button class="btn btn-sm btn-primary" data-lirow>Salva</button></div></div>`; }).join('')}
  </details>`;
}
async function liImport(btn) {
  const box = btn.closest('.li-paste'); const ta = $('[data-lipaste]', box);
  if (!ta.value.trim()) return toast('Incolla prima il testo della pagina LinkedIn', 'err');
  btn.disabled = true;
  try {
    const r = await api('/api/linkedin/import', { method: 'POST', body: JSON.stringify({ text: ta.value, post_id: btn.dataset.pid || undefined }) });
    const m = r.metrics;
    toast(`✅ "${r.post.title || 'Post'}": ${nf(m.impressions || 0)} impressioni, ${nf(m.reactions || 0)} reazioni, ${nf(m.comments || 0)} commenti, +${nf(m.followers_gained || 0)} follower`, 'ok');
    ta.value = '';
    return r;
  } catch (err) { toast(err.message, 'err'); } finally { btn.disabled = false; }
}
function bindLiTodo() {
  $$('#content [data-liimport]').forEach((b) => b.onclick = async () => { if (await liImport(b)) { S.liReminders = await api('/api/linkedin/reminders'); renderStats(); } });
  $$('[data-liedit]').forEach((b) => b.onclick = () => $('.li-manual', b.closest('.li-row')).classList.toggle('hidden'));
  $$('[data-lirow]').forEach((b) => b.onclick = async () => {
    const row = b.closest('[data-lipid]'); const body = {};
    $$('[data-lim]', row).forEach((i) => { if (i.value !== '') body[i.dataset.lim] = i.value; });
    try { await api(`/api/posts/${row.dataset.lipid}/linkedin-metrics`, { method: 'PUT', body: JSON.stringify(body) }); toast('Salvato', 'ok'); S.liReminders = await api('/api/linkedin/reminders'); renderStats(); } catch (err) { toast(err.message, 'err'); }
  });
  $('#folLiSave2')?.addEventListener('click', async () => {
    const n = Number($('#folLiN2').value); if (!(n >= 0) || $('#folLiN2').value === '') return toast('Inserisci un numero', 'err');
    try { await api('/api/followers', { method: 'POST', body: JSON.stringify({ channel: 'linkedin', count: n }) }); toast('Follower LinkedIn salvati', 'ok'); S.liReminders = await api('/api/linkedin/reminders'); renderStats(); } catch (err) { toast(err.message, 'err'); }
  });
}

// ---------------- commenti ----------------
S.cmFilter = S.cmFilter || 'todo';
function timeAgo(iso) {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min fa`;
  if (s < 86400) return `${Math.round(s / 3600)} h fa`;
  return `${Math.round(s / 86400)} g fa`;
}
S.cmTab = S.cmTab || 'social';
function cmTabs() {
  const li = S.status?.li_radar?.ready || 0;
  return `<div class="seg"><button data-ct="social" class="${S.cmTab === 'social' ? 'on' : ''}">Instagram e Threads</button><button data-ct="linkedin" class="${S.cmTab === 'linkedin' ? 'on' : ''}">LinkedIn · da commentare${li ? ` (${li})` : ''}</button></div>`;
}
function bindCmTabs() { $$('[data-ct]').forEach((b) => b.onclick = () => { S.cmTab = b.dataset.ct; renderComments(); }); }
async function renderComments() {
  if (S.cmTab === 'linkedin') return renderLiRadar();
  $('#topbar').innerHTML = `<h1>Commenti</h1>${cmTabs()}<div class="spacer"></div>
    <div class="seg">${[['todo', 'Da gestire'], ['replied', 'Risposti'], ['hidden', 'Nascosti'], ['ignored', 'Ignorati'], ['', 'Tutti']].map(([k, l]) => `<button data-cf="${k}" class="${S.cmFilter === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <button class="btn" id="cmSync">↻ Sincronizza</button>`;
  bindCmTabs();
  $$('[data-cf]').forEach((b) => b.onclick = () => { S.cmFilter = b.dataset.cf; renderComments(); });
  $('#cmSync').onclick = async (e) => { e.currentTarget.disabled = true; e.currentTarget.textContent = 'Sincronizzo…'; try { const r = await api('/api/comments/sync', { method: 'POST' }); toast(`${r.newComments || 0} nuovi commenti`, 'ok'); } catch (err) { toast(err.message, 'err'); } renderComments(); };
  const d = await api(`/api/comments${S.cmFilter ? `?status=${S.cmFilter}` : ''}`);
  S.status && (S.status.comments = d.counts); renderNavDots();
  if (!d.comments.length) {
    $('#content').innerHTML = `<div class="empty"><b>${S.cmFilter === 'todo' ? 'Tutto gestito 🎉' : 'Nessun commento'}</b>I commenti di Instagram e Threads arrivano qui da soli, con la stessa frequenza delle statistiche.</div>`;
    return;
  }
  $('#content').innerHTML = `<div class="note">I commenti LinkedIn non sono disponibili tramite API per i profili personali. Qui trovi <b>Instagram</b> e <b>Threads</b>. Le bozze preparate da Claude restano ferme finché non premi <b>Invia risposta</b>.</div>` +
    d.comments.map((c) => {
      const p = d.posts[c.post_id];
      const done = ['replied', 'hidden', 'ignored'].includes(c.status);
      return `<div class="cm st-${c.status}" data-cid="${esc(c.id)}">
        <div class="cthumb" data-open="${c.post_id || ''}" style="${p?.cover?.kind === 'image' ? `background-image:url('${p.cover.url}')` : ''}">${p?.cover ? '' : 'post'}</div>
        <div>
          <div class="cm-head"><span class="ch ch-${c.channel}">${ICON[c.channel]}</span><b>@${esc(c.username)}</b><span class="muted">${timeAgo(c.timestamp)}</span>
            ${c.like_count ? `<span class="muted">♡ ${c.like_count}</span>` : ''}
            <span style="margin-left:auto">${pill(({ new: 'scheduled', draft: 'partial', replied: 'published', hidden: 'failed', ignored: 'draft' })[c.status]).replace(/>[^<]*<\/span>$/, `>${({ new: 'Nuovo', draft: 'Bozza pronta', replied: 'Risposto', hidden: 'Nascosto', ignored: 'Ignorato' })[c.status] || c.status}</span>`)}</span></div>
          <div class="cm-post">${p ? `su “${esc(p.title || 'post')}”` : ''}${c.parent_id ? ' · <span class="cm-reply-to">risposta a un altro commento</span>' : ''}
            ${p?.urls?.[c.channel] ? ` · <a href="${esc(p.urls[c.channel])}" target="_blank">apri sul social ↗</a>` : ''}</div>
          <div class="cm-text">${esc(c.text)}</div>
          ${c.status === 'replied' && c.reply_text ? `<div class="sent">↳ ${esc(c.reply_text)}</div>` : ''}
          ${!done ? `${c.draft_note ? `<div class="draft-note">💡 ${esc(c.draft_note)}</div>` : ''}
            <textarea data-draft placeholder="Scrivi la risposta…">${esc(c.draft || '')}</textarea>
            <div class="actions">
              <button class="btn btn-sm btn-primary" data-act="reply">${ICON.send} Invia risposta</button>
              <button class="btn btn-sm" data-act="save">Salva bozza</button>
              <button class="btn btn-sm btn-ghost" data-act="ignore">Ignora</button>
              <button class="btn btn-sm btn-ghost btn-danger" data-act="hide">Nascondi</button>
            </div>` : `<div class="actions">${c.status === 'hidden' ? '<button class="btn btn-sm" data-act="unhide">Rendi visibile</button>' : ''}${c.status === 'ignored' ? '<button class="btn btn-sm" data-act="reopen">Riapri</button>' : ''}</div>`}
        </div></div>`;
    }).join('');
  $$('[data-open]').forEach((el) => el.dataset.open && (el.onclick = () => { location.hash = `post/${el.dataset.open}`; }));
  $$('.cm [data-act]').forEach((b) => b.onclick = async () => {
    const box = b.closest('.cm'); const id = encodeURIComponent(box.dataset.cid); const txt = $('[data-draft]', box)?.value || '';
    const act = b.dataset.act;
    try {
      if (act === 'reply') { if (!txt.trim()) return toast('Scrivi prima la risposta', 'err'); if (!confirm('Pubblicare questa risposta?')) return; b.disabled = true; await api(`/api/comments/${id}/reply`, { method: 'POST', body: JSON.stringify({ text: txt }) }); toast('Risposta pubblicata', 'ok'); }
      if (act === 'save') { await api(`/api/comments/${id}/draft`, { method: 'PUT', body: JSON.stringify({ draft: txt }) }); toast('Bozza salvata'); }
      if (act === 'ignore') await api(`/api/comments/${id}/status`, { method: 'POST', body: JSON.stringify({ status: 'ignored' }) });
      if (act === 'reopen') await api(`/api/comments/${id}/status`, { method: 'POST', body: JSON.stringify({ status: 'new' }) });
      if (act === 'hide') { if (!confirm('Nascondere questo commento? Resta visibile solo all\'autore.')) return; await api(`/api/comments/${id}/hide`, { method: 'POST', body: JSON.stringify({ hidden: true }) }); toast('Commento nascosto'); }
      if (act === 'unhide') await api(`/api/comments/${id}/hide`, { method: 'POST', body: JSON.stringify({ hidden: false }) });
      renderComments();
    } catch (err) { toast(err.message, 'err'); b.disabled = false; }
  });
}

// ---------------- radar LinkedIn ----------------
S.liFilter = S.liFilter || 'todo';
const LI_ST = { new: ['Bozza in preparazione', 'draft'], ready: ['Da approvare', 'scheduled'], queued: ['In coda', 'publishing'], posting: ['In pubblicazione', 'publishing'], posted: ['Pubblicato', 'published'], error: ['Errore', 'failed'], skipped: ['Scartato', 'draft'] };
async function renderLiRadar() {
  $('#topbar').innerHTML = `<h1>Commenti</h1>${cmTabs()}<div class="spacer"></div>
    <div class="seg">${[['todo', 'Da fare'], ['queued', 'In coda'], ['posted', 'Pubblicati'], ['error', 'Errori'], ['skipped', 'Scartati']].map(([k, l]) => `<button data-lf="${k}" class="${S.liFilter === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  bindCmTabs();
  $$('[data-lf]').forEach((b) => b.onclick = () => { S.liFilter = b.dataset.lf; renderLiRadar(); });
  const d = await api(`/api/li/targets?status=${S.liFilter}&days=${S.liFilter === 'posted' ? 30 : 3}`);
  const st = d.stats;
  const head = `<div class="li-head"><div><b>${st.posted_today}/${st.daily_limit}</b> commenti pubblicati oggi · <b>${st.ready || 0}</b> da approvare · <b>${(st.queued || 0) + (st.posting || 0)}</b> in coda</div>
    <span class="muted">I post li trova l'estensione <b>FF Radar</b> (icona in Chrome → scegli quanti post e clicca "Trova post"). Quando premi "Pubblica", il commento esce da solo entro pochi minuti, rispettando pause e limiti di sicurezza.</span></div>`;
  if (!d.targets.length) {
    $('#content').innerHTML = head + `<div class="empty"><b>${S.liFilter === 'todo' ? 'Nessun post da commentare' : 'Niente qui'}</b>${S.liFilter === 'todo' ? 'Apri l\'estensione FF Radar in Chrome e scegli quanti post vuoi e clicca "Trova post". Se non l\'hai ancora installata: Connessioni → Radar LinkedIn.' : ''}</div>`;
    return;
  }
  const byDay = {};
  for (const t of d.targets) (byDay[isoToLocal(t.found_at).date] ||= []).push(t);
  $('#content').innerHTML = head + Object.entries(byDay).map(([day, ts]) => `<h3 class="li-day">${day === todayYmd() ? 'Oggi' : fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })} · ${ts.length} post</h3>
    <div class="li-cards">${ts.map(liCard).join('')}</div>`).join('');
  $$('.li-card [data-more]').forEach((b) => b.onclick = () => { b.closest('.li-post').classList.add('open'); b.remove(); });
  $$('.li-card [data-la]').forEach((b) => b.onclick = async () => {
    const card = b.closest('.li-card'); const id = card.dataset.tid; const act = b.dataset.la; const ta = $('textarea', card);
    b.disabled = true;
    try {
      if (ta && ['queue', 'save'].includes(act)) await api(`/api/li/targets/${id}`, { method: 'PUT', body: JSON.stringify({ draft: ta.value }) });
      if (act === 'queue') { await api(`/api/li/targets/${id}/queue`, { method: 'POST' }); toast('In coda: l\'estensione lo pubblica entro pochi minuti', 'ok'); }
      if (act === 'save') toast('Commento salvato');
      if (act === 'regen') { b.textContent = '…'; await api(`/api/li/targets/${id}/regenerate`, { method: 'POST', body: JSON.stringify({ tone: b.dataset.tone || '' }) }); toast('Nuova bozza pronta'); }
      if (act === 'skip') await api(`/api/li/targets/${id}/skip`, { method: 'POST' });
      if (act === 'restore') await api(`/api/li/targets/${id}/restore`, { method: 'POST' });
      S.status = await api('/api/status'); renderNavDots(); renderLiRadar();
    } catch (err) { toast(err.message, 'err'); b.disabled = false; }
  });
}
const LI_TONES = [['', '🎲 Come prima'], ['curioso', '🤔 Curioso'], ['esperto', '🎯 Esperto'], ['empatico', '🤝 Empatico'], ['controcorrente', '⚡ Controcorrente'], ['aneddoto', '📖 Aneddoto'], ['breve', '✂️ Breve']];
function liCard(t) {
  const [lab, stc] = LI_ST[t.status] || [t.status, 'draft'];
  const editable = ['new', 'ready', 'error'].includes(t.status);
  return `<div class="li-card st-${t.status}" data-tid="${t.id}">
    <div class="li-card-head">
      <div class="avatar" style="background:#0A66C2">${esc((t.author || '?')[0])}</div>
      <div style="min-width:0;flex:1"><a href="${esc(t.author_url || '#')}" target="_blank"><b>${esc(t.author)}</b></a>
        <div class="li-meta">${t.followers != null ? `👥 ${nf(t.followers)} follower` : '👥 follower n.d.'} · ❤️ ${nf(t.reactions)} · 💬 ${nf(t.comments)}${t.age_hours != null ? ` · ⏱ ${t.age_hours < 1 ? Math.round(t.age_hours * 60) + ' min' : Math.round(t.age_hours) + ' h'}` : ''}</div></div>
      ${pill(stc).replace(/>[^<]*<\/span>$/, `>${lab}</span>`)}
    </div>
    ${t.category ? `<span class="li-cat">${esc(t.category)}</span>` : ''}
    <div class="li-post">${esc(t.text)}</div>${t.text.length > 320 ? '<button class="btn btn-sm btn-ghost" data-more>Mostra tutto il post</button>' : ''}
    <div class="li-my"><span>Il mio commento</span>
      ${t.draft_note ? `<div class="draft-note">${esc(t.draft_note)}</div>` : ''}
      ${editable ? `<textarea>${esc(t.draft || '')}</textarea>` : `<div class="sent">${esc(t.draft || '—')}</div>`}
      ${t.error ? `<p class="helper" style="color:var(--st-failed)">⚠️ ${esc(t.error)}</p>` : ''}
    </div>
    ${editable ? `<div class="li-tones"><span>↻ Rigenera</span>${LI_TONES.map(([k, l]) => `<button class="chip" data-la="regen" data-tone="${k}">${l}</button>`).join('')}</div>` : ''}
    <div class="actions">
      ${editable && t.draft ? `<button class="btn btn-sm btn-primary" data-la="queue">${ICON.send} Pubblica su LinkedIn</button>` : ''}
      ${editable ? `<button class="btn btn-sm btn-ghost" data-la="save">Salva</button><button class="btn btn-sm btn-ghost btn-danger" data-la="skip">Scarta</button>` : ''}
      ${t.status === 'skipped' ? '<button class="btn btn-sm" data-la="restore">Ripristina</button>' : ''}
      <a class="btn btn-sm btn-ghost" href="${esc(t.url)}" target="_blank" style="margin-left:auto">Apri ↗</a>
    </div></div>`;
}

// ---------------- connessioni ----------------
const CRED = {
  linkedin: { id: 'linkedin_client_id', secret: 'linkedin_client_secret', idL: 'Client ID', secretL: 'Client Secret', where: 'LinkedIn Developers → la tua app → Auth', url: 'https://www.linkedin.com/developers/apps' },
  instagram: { id: 'instagram_app_id', secret: 'instagram_app_secret', idL: 'ID app Instagram', secretL: 'Chiave segreta app Instagram', where: 'Meta for Developers → app → Instagram → Configurazione API con login Instagram', url: 'https://developers.facebook.com/apps' },
  youtube: { id: 'youtube_client_id', secret: 'youtube_client_secret', idL: 'ID client', secretL: 'Client secret', where: 'Google Cloud → API e servizi → Credenziali', url: 'https://console.cloud.google.com/apis/credentials' },
  threads: { id: 'threads_app_id', secret: 'threads_app_secret', idL: 'ID app Threads', secretL: 'Chiave segreta app Threads', where: 'Meta for Developers → app → Casi d\'uso → Threads → Impostazioni', url: 'https://developers.facebook.com/apps' },
};
async function renderConnections() {
  $('#topbar').innerHTML = `<h1>Connessioni</h1>`;
  const [status, settings] = await Promise.all([api('/api/status'), api('/api/settings')]);
  S.status = status; renderNavDots(); renderBanner();
  const card = (k) => {
    const x = status.connections[k]; const c = CRED[k];
    const days = x.expires_at ? relDays(x.expires_at) : null;
    const pct = days == null ? 0 : Math.max(0, Math.min(100, (days / 60) * 100));
    const barCls = x.expired || days < 3 ? 'err' : days < 10 ? 'warn' : '';
    return `<div class="card">
      <h2><span class="ch ch-${k} ch-lg">${ICON[k]}</span>${CH_NAME[k]}</h2>
      <p class="sub">${esc(x.note)}</p>
      ${x.connected ? `<div class="acct"><div class="avatar" style="${x.picture ? `background-image:url('${esc(x.picture)}')` : 'background:#888'}">${x.picture ? '' : esc((x.account || '?').replace('@', '')[0] || '?')}</div>
        <div style="flex:1"><b>${esc(x.account || 'Account collegato')}</b>
        ${x.expires_at ? `<div class="expbar"><i class="${barCls}" style="width:${pct}%"></i></div>` : ''}
        <small class="muted">${x.expired ? '⚠️ Scaduto' : x.expires_at ? `Scade il ${fmt(isoToLocal(x.expires_at).date, { day: 'numeric', month: 'long' })} · ${days} giorni` : 'Collegato · si rinnova da solo'}</small></div></div>` :
        `<div class="acct"><div class="avatar" style="background:#CCC">?</div><div><b>Non collegato</b><br><small class="muted">${x.configured ? 'Credenziali inserite: ora collega l\'account.' : 'Inserisci prima le credenziali qui sotto.'}</small></div></div>`}
      <div style="display:flex;gap:8px">
        <a class="btn ${x.connected && !x.expired ? '' : 'btn-primary'}" href="/oauth/${k}/start" ${x.configured ? '' : 'onclick="return false" style="opacity:.5;pointer-events:none"'}>${x.connected ? (k === 'linkedin' ? 'Rinnova (60 giorni)' : 'Ricollega') : 'Collega account'}</a>
        ${x.connected ? `<button class="btn btn-ghost btn-danger" data-disc="${k}">Scollega</button>` : ''}
      </div>
      <details class="creds" ${x.configured ? '' : 'open'}><summary>Credenziali app</summary>
        <p class="helper">Dove trovarle: <a href="${c.url}" target="_blank">${esc(c.where)}</a></p>
        <label class="field"><span>${c.idL}</span><input type="text" data-set="${c.id}" value="${esc(settings[c.id] || '')}"></label>
        <label class="field"><span>${c.secretL}</span><input type="password" data-set="${c.secret}" value="${esc(settings[c.secret] || '')}" placeholder="Incolla la chiave segreta"></label>
        <div class="field"><span>URL di reindirizzamento da inserire nell'app</span>
          <div class="copy"><input type="text" readonly value="${esc(status.redirects[k])}"><button class="btn btn-sm" data-copy="${esc(status.redirects[k])}">${ICON.copy}</button></div></div>
        <button class="btn btn-sm btn-primary" data-save="${k}">Salva credenziali</button>
      </details>
    </div>`;
  };
  $('#content').innerHTML = `<div class="conn-grid">${['linkedin', 'instagram', 'threads', 'youtube'].map(card).join('')}
    <div class="card"><h2>🤖 Collegamento con Claude (MCP)</h2>
      <p class="sub">Aggiungi questo indirizzo in Claude → Impostazioni → Connettori → Aggiungi connettore personalizzato. È una chiave: non condividerla.</p>
      <div class="copy"><input type="text" readonly value="${esc(status.mcp_url)}" id="mcpUrl"><button class="btn btn-sm" data-copy="${esc(status.mcp_url)}">${ICON.copy}</button></div>
      <p class="helper">Con questo connettore Claude può caricare media, creare, modificare e programmare i post al posto tuo.</p>
    </div>
    <div class="card"><h2>⚙️ Avanzate</h2><p class="sub">Versioni delle API. Cambiale solo se una piattaforma lo richiede.</p>
      <div class="row2"><label class="field"><span>Versione API LinkedIn</span><input type="text" data-set="linkedin_version" value="${esc(settings.linkedin_version || '')}" placeholder="202605"></label>
      <label class="field"><span>Versione API Instagram</span><input type="text" data-set="instagram_version" value="${esc(settings.instagram_version || '')}" placeholder="v23.0"></label></div>
      <button class="btn btn-sm" data-save="adv">Salva</button>
    </div>
    <div class="card" style="grid-column:1/-1" id="radarCard"><h2>📡 Radar LinkedIn</h2><p class="sub">L'estensione Chrome cerca i post del tuo target. L'AI prepara i commenti e tu li approvi in Commenti → LinkedIn.</p>
      <div class="row2"><div>
        <b>1. Installa l'estensione</b>
        <ol class="helper" style="margin:6px 0 10px;padding-left:18px"><li><a href="/assets/ff-radar.zip" download>Scarica FF Radar (.zip)</a> e decomprimilo.</li><li>Apri <code>chrome://extensions</code> e attiva <b>Modalità sviluppatore</b>.</li><li>Clicca <b>Carica estensione non pacchettizzata</b> e scegli la cartella.</li><li>Clicca l'icona FF Radar e incolla il token qui sotto.</li></ol>
        <div class="copy"><input type="password" readonly value="${esc((status.mcp_url || '').split('/mcp/')[1] || '')}" id="apiTok"><button class="btn btn-sm" data-copy="${esc((status.mcp_url || '').split('/mcp/')[1] || '')}">${ICON.copy} Copia token</button></div>
      </div><div id="radarRules"></div></div>
      <label class="field" style="margin-top:12px"><span>Categorie del target (una per riga: <i>Nome: parola chiave, parola chiave</i>)</span><textarea id="radarCats" style="min-height:110px"></textarea></label>
      <label class="field"><span>Stile dei commenti</span><textarea id="radarStyle" style="min-height:120px"></textarea></label>
      <button class="btn btn-sm btn-primary" id="radarSave">Salva radar</button>
    </div>
    <div class="card" style="grid-column:1/-1"><h2>🤖 Risposte ai commenti con AI</h2><p class="sub">A ogni sincronizzazione un modello leggero via OpenRouter legge i commenti nuovi di Instagram e Threads. Prepara le bozze di risposta, nasconde spam e insulti e ignora emoji e ringraziamenti brevi. Le risposte non partono mai da sole: le approvi tu dalla pagina Commenti.</p>
      <div class="row2">
        <label class="field"><span>Chiave API OpenRouter</span><input type="password" data-set="openrouter_api_key" value="${esc(settings.openrouter_api_key || '')}" placeholder="sk-or-…"></label>
        <label class="field"><span>Modello</span><input type="text" data-set="ai_model" value="${esc(settings.ai_model || '')}" placeholder="openai/gpt-4o-mini"></label>
      </div>
      <div class="row2">
        <label class="field"><span>Analisi automatica</span><select data-set="ai_enabled"><option value="1" ${settings.ai_enabled !== '0' ? 'selected' : ''}>Attiva</option><option value="0" ${settings.ai_enabled === '0' ? 'selected' : ''}>Disattiva</option></select></label>
        <label class="field"><span>Spam e insulti</span><select data-set="ai_autohide"><option value="1" ${settings.ai_autohide !== '0' ? 'selected' : ''}>Nascondi in automatico</option><option value="0" ${settings.ai_autohide === '0' ? 'selected' : ''}>Segnala soltanto</option></select></label>
      </div>
      <label class="field"><span>Tono di voce (istruzioni per le bozze)</span><textarea data-set="ai_tone" style="min-height:150px" id="aiTone">${esc(settings.ai_tone || '')}</textarea></label>
      <div style="display:flex;gap:8px"><button class="btn btn-sm btn-primary" data-save="ai">Salva</button><button class="btn btn-sm" id="aiTest">Prova con un commento di esempio</button></div>
      <div id="aiOut" class="helper"></div>
    </div>
    <div class="card"><h2>🔒 Password di accesso</h2><p class="sub">Cambia la password per entrare in FF Social. Gli altri dispositivi collegati verranno disconnessi.</p>
      <form id="pwForm">
        <label class="field"><span>Password attuale</span><input type="password" id="pwCur" autocomplete="current-password" required></label>
        <label class="field"><span>Nuova password (almeno 10 caratteri)</span><input type="password" id="pwNew" autocomplete="new-password" minlength="10" required></label>
        <label class="field"><span>Ripeti nuova password</span><input type="password" id="pwNew2" autocomplete="new-password" minlength="10" required></label>
        <button class="btn btn-sm btn-primary" type="submit">Cambia password</button>
      </form>
    </div></div>`;
  api('/api/li/config').then((c) => {
    $('#radarCats').value = c.categories.map((x) => `${x.name}: ${(x.keywords || []).join(', ')}`).join('\n');
    $('#radarStyle').value = c.style;
    const R = c.rules; const f = (k, l, w = 90) => `<label><span>${l}</span><input type="number" data-rr="${k}" value="${R[k]}" style="width:${w}px"></label>`;
    $('#radarRules').innerHTML = `<b>2. Regole di sicurezza e filtri</b><div class="li-form">${f('min_followers', 'Follower min', 100)}${f('max_followers', 'Follower max', 100)}${f('max_age_hours', 'Età max (h)')}${f('min_reactions', 'Reazioni min')}${f('max_comments', 'Commenti max')}${f('daily_limit', 'Commenti/giorno')}${f('min_gap_min', 'Pausa min (min)')}${f('max_gap_min', 'Pausa max (min)')}${f('hour_from', 'Dalle ore')}${f('hour_to', 'Alle ore')}</div>`;
  });
  $('#content').insertAdjacentHTML('beforeend', '<button class="btn mobile-only" id="logoutM" style="margin-top:16px;width:100%">Esci dall\'app</button>');
  $('#logoutM').onclick = async () => { await fetch('/logout'); location.reload(); };
  $('#radarSave').onclick = async () => {
    const categories = $('#radarCats').value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [n, k = ''] = l.split(':'); return { name: n.trim(), keywords: k.split(',').map((x) => x.trim()).filter(Boolean) }; }).filter((c) => c.keywords.length);
    const rules = {}; $$('[data-rr]').forEach((i) => { rules[i.dataset.rr] = Number(i.value); });
    if (rules.daily_limit > 12) { rules.daily_limit = 12; toast('Per sicurezza il limite massimo è 12 commenti al giorno'); }
    try { await api('/api/li/config', { method: 'PUT', body: JSON.stringify({ categories, rules, style: $('#radarStyle').value }) }); toast('Radar salvato', 'ok'); } catch (err) { toast(err.message, 'err'); }
  };
  if (!settings.ai_tone) api('/api/ai/defaults').then((d) => { const t = $('#aiTone'); if (t && !t.value) t.value = d.tone; });
  $('#aiTest').onclick = async (e) => {
    e.currentTarget.disabled = true; $('#aiOut').textContent = 'Provo…';
    try { const r = await api('/api/ai/test', { method: 'POST' }); $('#aiOut').innerHTML = `${r.post ? `<b>Post usato come contesto:</b> ${esc(r.post)}<br>` : ''}<b>Commento di prova:</b> «Ma questa cosa vale anche per le grafiche dei post social?»<br><b>Azione:</b> ${esc(r.action)} · <b>Nota:</b> ${esc(r.note || '')}<br><b>Bozza:</b> ${esc(r.reply || '—')}${r.slides ? `<details style='margin-top:6px'><summary>Testo delle slide letto</summary><pre style='white-space:pre-wrap'>${esc(r.slides)}</pre></details>` : ''}`; }
    catch (err) { $('#aiOut').textContent = err.message; }
    e.currentTarget.disabled = false;
  };
  $('#pwForm').onsubmit = async (e) => {
    e.preventDefault();
    const cur = $('#pwCur').value, n1 = $('#pwNew').value, n2 = $('#pwNew2').value;
    if (n1 !== n2) return toast('Le due nuove password non coincidono', 'err');
    try {
      await api('/api/password', { method: 'POST', body: JSON.stringify({ current: cur, next: n1 }) });
      e.target.reset(); toast('Password cambiata ✅', 'ok');
    } catch (err) { toast(err.message, 'err'); }
  };
  $$('[data-copy]').forEach((b) => b.onclick = () => { navigator.clipboard.writeText(b.dataset.copy); toast('Copiato'); });
  $$('[data-disc]').forEach((b) => b.onclick = async () => {
    if (!confirm(`Scollegare ${CH_NAME[b.dataset.disc]}?`)) return;
    await api(`/api/disconnect/${b.dataset.disc}`, { method: 'POST' }); renderConnections();
  });
  $$('[data-save]').forEach((b) => b.onclick = async () => {
    const box = b.closest('.card'); const body = {};
    $$('[data-set]', box).forEach((i) => { body[i.dataset.set] = i.value; });
    try { await api('/api/settings', { method: 'PUT', body: JSON.stringify(body) }); toast('Salvato', 'ok'); renderConnections(); } catch (err) { toast(err.message, 'err'); }
  });
}

// ---------------- editor ----------------
let ED = null; // { post, draft, tab, dirty }

function blankDraft(day) {
  return {
    id: null, title: '', series: '', notes: '', status: 'scheduled',
    date: day || todayYmd(), time: '09:00',
    channels: { linkedin: { enabled: true, text: '', media: [] }, instagram: { enabled: false, text: '', media: [] }, threads: { enabled: false, text: '', media: [] }, story: { enabled: false, text: '', media: [] } },
    results: {}, metrics: {}, media: {},
  };
}
async function openEditor(id, day) {
  let draft;
  if (id) {
    let p = S.posts.find((x) => x.id === id);
    try { p = await api(`/api/posts/${id}`); } catch (e) { toast(e.message, 'err'); location.hash = lastViewHash; return; }
    const l = isoToLocal(p.scheduled_at);
    draft = { ...structuredClone(p), date: l.date || todayYmd(), time: l.time || '09:00' };
    if (draft.status !== 'draft' && draft.status !== 'scheduled') draft.origStatus = draft.status;
    if (draft.status === 'failed') draft.status = 'scheduled';
  } else {
    draft = blankDraft(day);
  }
  ED = { draft, tab: CH.find((c) => draft.channels[c].enabled) || 'linkedin', dirty: false };
  renderEditor();
}
function closeEditor(silent) {
  $('.overlay:not(.modal-ov)')?.remove(); $('.drawer')?.remove(); ED = null;
  if (!silent) location.hash = lastViewHash;
}
function mediaById(id) { return ED.draft.media[id] || S.media.find((m) => m.id === id); }
function isLocked() { return ['published', 'partial', 'publishing'].includes(ED.draft.origStatus || ED.draft.status) && ED.draft.status !== 'scheduled' && ED.draft.status !== 'draft'; }

function clientIssues(d) {
  const out = [];
  const on = CH.filter((c) => d.channels[c].enabled);
  if (!on.length) out.push('Seleziona almeno un canale.');
  if (!d.date) out.push('Manca la data.');
  for (const c of on) {
    const ch = d.channels[c]; const ms = ch.media.map(mediaById).filter(Boolean); const k = ms.map((m) => m.kind);
    if (ch.text.length > CH_LIMIT[c]) out.push(`${CH_NAME[c]}: testo troppo lungo (${ch.text.length}/${CH_LIMIT[c]}).`);
    if (c === 'linkedin') {
      if (!ch.text.trim() && !ms.length) out.push('LinkedIn: scrivi il testo del post.');
      if (k.includes('pdf') && k.length > 1) out.push('LinkedIn: il PDF va pubblicato da solo.');
      if (k.includes('video') && k.length > 1) out.push('LinkedIn: il video va pubblicato da solo.');
    }
    if (c === 'instagram') {
      if (!ms.length) out.push('Instagram: aggiungi almeno un\'immagine o un video.');
      if (k.includes('pdf')) out.push('Instagram: niente PDF, usa le immagini delle slide.');
      if (ms.some((m) => m.kind === 'image' && m.mime !== 'image/jpeg')) out.push('Instagram: le immagini devono essere JPEG.');
      if (ms.length > 10) out.push('Instagram: massimo 10 elementi.');
    }
    if (c === 'story') {
      if (!ms.length) out.push('Storia: aggiungi almeno un\'immagine o un video.');
      if (k.includes('pdf')) out.push('Storia: niente PDF.');
      if (ms.some((m) => m.kind === 'image' && m.mime !== 'image/jpeg')) out.push('Storia: le immagini devono essere JPEG.');
      if (ms.length > 10) out.push('Storia: massimo 10 elementi.');
    }
    if (c === 'threads') {
      if (!ch.text.trim() && !ms.length) out.push('Threads: scrivi il testo.');
      if (k.includes('pdf')) out.push('Threads: niente PDF.');
      if (ms.length > 20) out.push('Threads: massimo 20 elementi.');
    }
  }
  if (d.status === 'scheduled' && d.date && localToIso(d.date, d.time) < new Date().toISOString() && !d.id) out.push('Data/ora nel passato: il post uscirà subito dopo il salvataggio.');
  return out;
}
const CH_HELP = {
  linkedin: 'Carosello = 1 PDF da solo. Oppure 1-20 immagini, oppure 1 video.',
  instagram: '1 immagine = post · 2-10 immagini/video = carosello · 1 video = Reel. Formato consigliato 4:5.',
  threads: 'Max 500 caratteri. Solo testo, 1 immagine/video, oppure carosello fino a 20.',
  story: 'Ogni immagine o video diventa una storia (formato 9:16, max 10). Il testo non è supportato dalle API: va scritto dentro la grafica.',
};

function renderEditor() {
  const d = ED.draft;
  const locked = isLocked();
  const isNew = !d.id;
  $('.overlay:not(.modal-ov)')?.remove(); $('.drawer')?.remove();
  const ov = document.createElement('div'); ov.className = 'overlay';
  ov.onclick = () => tryClose();
  const dr = document.createElement('div'); dr.className = 'drawer';
  const issues = locked ? [] : clientIssues(d);
  dr.innerHTML = `
    <div class="drawer-head">
      <h2>${isNew ? 'Nuovo post' : esc(postTitle(d))}</h2>
      ${!isNew ? pill(d.origStatus || d.status) : ''}
      <button class="btn btn-icon btn-ghost" id="edClose" title="Chiudi (Esc)">${ICON.close}</button>
    </div>
    <div class="drawer-body">
      <div class="ed-form">
        ${locked ? `<div class="issues" style="background:#EEF9F2;border-color:#BFE6CF;color:#0F5F38">Questo post è già uscito: puoi modificare solo titolo, serie e note. ${d.status === 'partial' ? 'I canali in errore si possono ritentare con "Riprova".' : ''}</div>` : ''}
        ${issues.length ? `<div class="issues"><b>Da sistemare prima di programmare</b><ul>${issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : ''}

        <div class="section">
          <p class="section-title">🗓️ Quando</p>
          <div class="row2">
            <label class="field"><span>Giorno</span><input type="date" id="edDate" value="${d.date}" ${locked ? 'disabled' : ''}></label>
            <label class="field"><span>Ora (Italia)</span><input type="time" id="edTime" value="${d.time}" step="300" ${locked ? 'disabled' : ''}></label>
          </div>
          ${locked ? '' : `<div class="status-pick">
            <label class="st-scheduled ${d.status === 'scheduled' ? 'on' : ''}"><input type="radio" name="st" value="scheduled" ${d.status === 'scheduled' ? 'checked' : ''}><b>✅ Programmato</b><span>Esce da solo all'orario indicato</span></label>
            <label class="st-draft ${d.status === 'draft' ? 'on' : ''}"><input type="radio" name="st" value="draft" ${d.status === 'draft' ? 'checked' : ''}><b>📝 Bozza</b><span>Resta ferma finché non la approvi</span></label>
          </div>`}
        </div>

        <div class="section">
          <p class="section-title">✍️ Contenuto per canale</p>
          <div class="ch-tabs">${CH.map((c) => `<div class="ch-tab ${ED.tab === c ? 'active' : ''} ${d.channels[c].enabled ? '' : 'off'}" data-tab="${c}">
            <span class="ch ch-${c} ch-lg">${ICON[c]}</span>${CH_NAME[c]}
            <label class="toggle" title="Pubblica su ${CH_NAME[c]}"><input type="checkbox" data-en="${c}" ${d.channels[c].enabled ? 'checked' : ''} ${locked ? 'disabled' : ''}><i></i></label>
          </div>`).join('')}</div>
          ${channelPanel(ED.tab, locked)}
        </div>

        <div class="section">
          <p class="section-title">🏷️ Dettagli interni</p>
          <div class="row2">
            <label class="field"><span>Titolo (solo per te)</span><input type="text" id="edTitle" value="${esc(d.title)}" placeholder="Es. Smetti di usare il nero puro"></label>
            <label class="field"><span>Serie del piano editoriale</span><input type="text" id="edSeries" value="${esc(d.series)}" placeholder="Es. Smetti di…" list="seriesList"></label>
          </div>
          <datalist id="seriesList">${[...new Set(S.posts.map((p) => p.series).filter(Boolean))].map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
          <label class="field"><span>Note</span><input type="text" id="edNotes" value="${esc(d.notes)}" placeholder="Fonte, idea, riferimento…"></label>
          <label class="field"><span>Testo delle slide (contesto per l'AI dei commenti)</span><textarea id="edSlides" style="min-height:90px" placeholder="1. TITOLO – sottotesto&#10;2. …  (se lo lasci vuoto, l'AI legge le immagini da sola)">${esc(d.slides_text || '')}</textarea></label>
        </div>

        ${!isNew && Object.keys(d.results || {}).length ? resultsHtml(d) : ''}
      </div>
      <div class="ed-prev" id="edPrev"></div>
    </div>
    <div class="drawer-foot">
      ${!isNew ? `<button class="btn btn-ghost btn-danger" id="edDel">${ICON.trash} Elimina</button><button class="btn btn-ghost" id="edDup">${ICON.copy} Duplica</button>` : ''}
      <div class="spacer"></div>
      ${!isNew && (d.origStatus || d.status) !== 'published' ? `<button class="btn" id="edPub" title="Pubblica adesso, senza aspettare l'orario">${ICON.send} ${['failed', 'partial'].includes(d.origStatus) ? 'Riprova ora' : 'Pubblica ora'}</button>` : ''}
      <button class="btn" id="edCancel">Annulla</button>
      <button class="btn ${d.status === 'scheduled' && !locked ? 'btn-accent' : 'btn-primary'}" id="edSave">${locked ? 'Salva dettagli' : d.status === 'scheduled' ? 'Programma' : 'Salva bozza'}</button>
    </div>`;
  document.body.append(ov, dr);
  bindEditor(dr, locked);
  renderPreview();
}

function channelPanel(c, locked) {
  const ch = ED.draft.channels[c];
  const lim = CH_LIMIT[c];
  const others = CH.filter((x) => x !== c && x !== 'story' && ED.draft.channels[x].text.trim());
  return `<div class="ch-panel">
    ${c === 'story' ? '' : `<label class="field"><span>Testo ${c === 'instagram' ? '(didascalia)' : 'del post'}</span>
      <textarea id="edText" placeholder="Scrivi il testo per ${CH_NAME[c]}…" ${locked ? 'disabled' : ''}>${esc(ch.text)}</textarea></label>
    <div class="counter ${ch.text.length > lim ? 'over' : ''}" id="edCount">${ch.text.length} / ${lim}</div>`}
    ${!locked && c !== 'story' && others.length ? `<div class="mini-actions" style="margin:-4px 0 12px">${others.map((o) => `<button class="btn btn-sm btn-ghost" data-copytext="${o}">↳ Usa testo di ${CH_NAME[o]}</button>`).join('')}</div>` : ''}
    <div class="field"><span>Media ${ch.media.length ? `(${ch.media.length})` : ''} · trascina per riordinare</span>
      <div class="strip" id="edStrip">${ch.media.map((id, i) => { const m = mediaById(id); return `<div class="mi" draggable="${!locked}" data-i="${i}" style="${m?.kind === 'image' ? `background-image:url('${m.url}')` : ''}">
        ${!m ? '<span style="font-size:11px;color:#c00">mancante</span>' : m.kind === 'video' ? `<video src="${m.url}#t=0.5" muted preload="metadata"></video>` : m.kind === 'pdf' ? `<div class="pdf-ph" style="transform:scale(.8)">${ICON.pdf}PDF</div>` : ''}
        <span class="n">${i + 1}</span>${locked ? '' : `<button class="x" data-rm="${i}" title="Togli">✕</button>`}</div>`; }).join('')}
        ${locked ? '' : `<button class="add" id="edAddMedia">${ICON.plus.replace('<svg', '<svg width="20" height="20"')}Aggiungi</button>`}
      </div>
      <p class="helper">${CH_HELP[c]}</p>
      ${!locked && c !== 'linkedin' && ED.draft.channels.linkedin.media.length && !ch.media.length ? `<button class="btn btn-sm btn-ghost" data-copymedia="linkedin">↳ Usa le immagini di LinkedIn</button>` : ''}
      ${!locked && ['threads', 'story'].includes(c) && ED.draft.channels.instagram.media.length && !ch.media.length ? `<button class="btn btn-sm btn-ghost" data-copymedia="instagram">↳ Usa i media di Instagram</button>` : ''}
    </div></div>`;
}

function resultsHtml(d) {
  const rows = CH.filter((c) => d.results[c]).map((c) => {
    const r = d.results[c];
    const met = d.metrics?.[c];
    const metHtml = met && !met.error && !met.note ? `<div class="metrics">${Object.entries(met).filter(([k]) => k !== 'updated_at').map(([k, v]) => `<div class="metric"><b>${v ?? '–'}</b><span>${esc({ views: 'Visualizz.', reach: 'Copertura', likes: 'Like', comments: 'Commenti', shares: 'Condivis.', saved: 'Salvati', total_interactions: 'Interazioni', replies: 'Risposte', reposts: 'Repost', quotes: 'Citazioni' }[k] || k)}</span></div>`).join('')}</div>` : met?.note ? `<p class="helper">${esc(met.note)}</p>` : met?.error ? `<p class="helper">Metriche: ${esc(met.error)}</p>` : '';
    const liForm = c === 'linkedin' && r.status === 'published' ? `${liPasteHtml(d.id)}<div class="li-form" data-liform>
      ${LI_FIELDS.map(([k, l]) => `<label><span>${l}</span><input type="number" min="0" data-lim="${k}" value="${met?.[k] ?? ''}"></label>`).join('')}
      <button class="btn btn-sm" data-lisave>Salva a mano</button></div><div id="liHist"></div>
      <p class="helper">LinkedIn non dà le statistiche via API: copia i numeri da "Visualizza statistiche" sotto il post.${met?.updated_at ? ` Ultimo aggiornamento: ${new Date(met.updated_at).toLocaleString('it-IT', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' })}` : ''}</p>` : '';
    return `<div><div class="result"><span class="ch ch-${c} ch-lg">${ICON[c]}</span>
      ${r.status === 'published' ? `<span>Pubblicato ${r.at ? `il ${new Date(r.at).toLocaleString('it-IT', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' })}` : ''}</span>${r.url ? `<a href="${esc(r.url)}" target="_blank" style="margin-left:auto">Apri il post ↗</a>` : ''}` : `<span class="err">❌ ${esc(r.error || 'Errore')}</span>`}
    </div>${c === 'linkedin' ? liForm : metHtml}</div>`;
  }).join('');
  const anyPub = ['instagram', 'threads'].some((c) => d.results[c]?.status === 'published');
  return `<div class="section"><p class="section-title">📊 Esito e statistiche ${anyPub ? '<button class="btn btn-sm" id="edMetrics" style="margin-left:auto">Aggiorna statistiche</button>' : ''}</p><div class="results">${rows}</div></div>`;
}

function bindEditor(dr, locked) {
  const d = ED.draft;
  const mark = () => { ED.dirty = true; };
  $('#edClose', dr).onclick = tryClose;
  $('#edCancel', dr).onclick = tryClose;
  $('#edTitle', dr).oninput = (e) => { d.title = e.target.value; mark(); };
  $('#edSeries', dr).oninput = (e) => { d.series = e.target.value; mark(); };
  $('#edNotes', dr).oninput = (e) => { d.notes = e.target.value; mark(); };
  $('#edSlides', dr).oninput = (e) => { d.slides_text = e.target.value; mark(); };
  if (!locked) {
    $('#edDate', dr).onchange = (e) => { d.date = e.target.value; mark(); renderEditorKeep(); };
    $('#edTime', dr).onchange = (e) => { d.time = e.target.value; mark(); renderPreview(); };
    $$('input[name=st]', dr).forEach((r) => r.onchange = () => { d.status = r.value; mark(); renderEditorKeep(); });
    $$('[data-en]', dr).forEach((t) => {
      t.onclick = (e) => e.stopPropagation();
      t.onchange = () => { d.channels[t.dataset.en].enabled = t.checked; if (t.checked) ED.tab = t.dataset.en; mark(); renderEditorKeep(); };
    });
    const ta = $('#edText', dr);
    if (ta) ta.oninput = () => {
      d.channels[ED.tab].text = ta.value; mark();
      const cnt = $('#edCount', dr); const lim = CH_LIMIT[ED.tab];
      cnt.textContent = `${ta.value.length} / ${lim}`; cnt.classList.toggle('over', ta.value.length > lim);
      renderPreview();
    };
    if (ta) ta.onblur = () => renderIssuesOnly();
    $$('[data-copytext]', dr).forEach((b) => b.onclick = () => { d.channels[ED.tab].text = d.channels[b.dataset.copytext].text; mark(); renderEditorKeep(); });
    $$('[data-copymedia]', dr).forEach((b) => b.onclick = () => {
      d.channels[ED.tab].media = d.channels[b.dataset.copymedia].media.filter((id) => { const m = mediaById(id); return m && m.kind !== 'pdf'; });
      mark(); renderEditorKeep();
    });
    $$('[data-rm]', dr).forEach((b) => b.onclick = () => { d.channels[ED.tab].media.splice(Number(b.dataset.rm), 1); mark(); renderEditorKeep(); });
    $('#edAddMedia', dr).onclick = () => openPicker(ED.tab);
    // riordino
    let from = null;
    $$('#edStrip .mi', dr).forEach((el) => {
      el.ondragstart = () => { from = Number(el.dataset.i); el.classList.add('dragging'); };
      el.ondragend = () => el.classList.remove('dragging');
      el.ondragover = (e) => e.preventDefault();
      el.ondrop = (e) => {
        e.preventDefault(); const to = Number(el.dataset.i);
        if (from == null || from === to) return;
        const arr = d.channels[ED.tab].media; const [x] = arr.splice(from, 1); arr.splice(to, 0, x);
        mark(); renderEditorKeep();
      };
    });
  }
  $$('[data-tab]', dr).forEach((t) => t.onclick = () => { ED.tab = t.dataset.tab; renderEditorKeep(); });
  $('#edSave', dr).onclick = saveEditor;
  $('#edDel', dr)?.addEventListener('click', async () => {
    if (!confirm('Eliminare questo post? Se è già pubblicato, resta comunque sui social.')) return;
    await api(`/api/posts/${d.id}`, { method: 'DELETE' }); await reloadPosts(); toast('Post eliminato'); ED.dirty = false; closeEditor(); renderView();
  });
  $('#edDup', dr)?.addEventListener('click', async () => {
    const p = await api(`/api/posts/${d.id}/duplicate`, { method: 'POST' }); await reloadPosts(); toast('Duplicato come bozza', 'ok'); ED.dirty = false; location.hash = `post/${p.id}`;
  });
  $('#edPub', dr)?.addEventListener('click', async (e) => {
    if (ED.dirty && !confirm('Hai modifiche non salvate: le salvo prima di pubblicare?')) return;
    if (!confirm('Pubblicare adesso sui canali attivi?')) return;
    const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Pubblicazione…';
    try {
      if (ED.dirty) await persist();
      const p = await api(`/api/posts/${d.id}/publish`, { method: 'POST' });
      await reloadPosts();
      toast(p.status === 'published' ? 'Pubblicato! 🎉' : p.status === 'partial' ? 'Pubblicato solo in parte: controlla gli errori' : 'Pubblicazione fallita: vedi errori', p.status === 'published' ? 'ok' : 'err');
      ED.dirty = false; openEditor(d.id); renderView();
    } catch (err) { toast(err.message, 'err'); btn.disabled = false; }
  });
  $('[data-lisave]', dr)?.addEventListener('click', async (e) => {
    const box = e.currentTarget.closest('[data-liform]'); const body = {};
    $$('[data-lim]', box).forEach((i) => { if (i.value !== '') body[i.dataset.lim] = i.value; });
    try { await api(`/api/posts/${d.id}/linkedin-metrics`, { method: 'PUT', body: JSON.stringify(body) }); toast('Statistiche LinkedIn salvate', 'ok'); openEditor(d.id); } catch (err) { toast(err.message, 'err'); }
  });
  $('[data-liimport]', dr)?.addEventListener('click', async (e) => { if (await liImport(e.currentTarget)) openEditor(d.id); });
  if ($('#liHist', dr)) api(`/api/posts/${d.id}/history`).then((h) => {
    const li = h.filter((x) => x.channel === 'linkedin');
    if (li.length < 1) return;
    const pub = d.results?.linkedin?.at ? new Date(d.results.linkedin.at) : null;
    $('#liHist', dr).innerHTML = `<table class="li-hist"><tr><th>Quando</th><th>Impressioni</th><th>Reazioni</th><th>Commenti</th><th>Follower +</th></tr>${li.map((x) => `<tr><td>${pub ? `giorno ${Math.max(0, Math.round((new Date(x.created_at) - pub) / 86400000))}` : ''} <small class="muted">${new Date(x.created_at).toLocaleDateString('it-IT', { timeZone: TZ, day: 'numeric', month: 'short' })}</small></td><td>${nf(x.data.impressions || 0)}</td><td>${nf(x.data.reactions || 0)}</td><td>${nf(x.data.comments || 0)}</td><td>${nf(x.data.followers_gained || 0)}</td></tr>`).join('')}</table>`;
  }).catch(() => {});
  $('#edMetrics', dr)?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    try { await api(`/api/posts/${d.id}/metrics`, { method: 'POST' }); openEditor(d.id); } catch (err) { toast(err.message, 'err'); }
  });
}
function renderEditorKeep() {
  const f = $('.ed-form'); const top = f ? f.scrollTop : 0;
  renderEditor();
  $('.ed-form').scrollTop = top;
  $('.drawer').style.animation = 'none';
}
function renderIssuesOnly() {
  const f = $('.ed-form'); if (!f || isLocked()) return;
  const issues = clientIssues(ED.draft);
  const old = $('.issues', f);
  const html = issues.length ? `<div class="issues"><b>Da sistemare prima di programmare</b><ul>${issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : '';
  if (old) old.outerHTML = html || '<span></span>'; else if (html) f.insertAdjacentHTML('afterbegin', html);
}
function tryClose() {
  if (ED?.dirty && !confirm('Chiudere senza salvare le modifiche?')) return;
  closeEditor();
}
async function persist() {
  const d = ED.draft;
  const body = isLocked()
    ? { title: d.title, series: d.series, notes: d.notes, slides_text: d.slides_text || '' }
    : { title: d.title, series: d.series, notes: d.notes, slides_text: d.slides_text || '', status: d.status, scheduled_at: localToIso(d.date, d.time), channels: d.channels };
  const p = d.id ? await api(`/api/posts/${d.id}`, { method: 'PUT', body: JSON.stringify(body) }) : await api('/api/posts', { method: 'POST', body: JSON.stringify(body) });
  ED.dirty = false;
  d.id = p.id;
  return p;
}
async function saveEditor() {
  const d = ED.draft;
  if (!isLocked() && d.status === 'scheduled') {
    const blocking = clientIssues(d).filter((i) => !i.startsWith('Data/ora nel passato'));
    if (blocking.length) { toast('Sistema i punti evidenziati oppure salva come bozza', 'err'); renderIssuesOnly(); $('.ed-form').scrollTop = 0; return; }
  }
  const btn = $('#edSave'); btn.disabled = true;
  try {
    const p = await persist();
    await reloadPosts();
    toast(isLocked() ? 'Salvato' : p.status === 'scheduled' ? `Programmato per ${fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })} alle ${d.time}` : 'Bozza salvata', 'ok');
    S.cursor = d.date;
    closeEditor(); renderView();
  } catch (err) { toast(err.message, 'err'); btn.disabled = false; }
}

// ---------------- picker media ----------------
function openPicker(channel) {
  const allowPdf = channel === 'linkedin';
  const sel = [];
  const ov = document.createElement('div'); ov.className = 'overlay modal-ov';
  const md = document.createElement('div'); md.className = 'modal';
  const close = () => { ov.remove(); md.remove(); };
  ov.onclick = close;
  const draw = () => {
    const list = S.media.filter((m) => allowPdf || m.kind !== 'pdf');
    md.innerHTML = `<div class="modal-head"><h3>Aggiungi media a ${CH_NAME[channel]}</h3><button class="btn btn-icon btn-ghost" data-x>${ICON.close}</button></div>
      <div class="modal-body">${dropzoneHtml()}
        ${list.length ? `<div class="media-grid">${list.map((m) => { const n = sel.indexOf(m.id); return `<div class="mtile ${n >= 0 ? 'sel' : ''}" data-pick="${m.id}" title="${esc(m.name)}">${mediaThumb(m)}${n >= 0 ? `<span class="num">${n + 1}</span>` : ''}<div class="mname"><span class="kind ${m.kind}">${m.kind === 'image' ? 'img' : m.kind}</span>${esc(m.name)}</div></div>`; }).join('')}</div>` : '<p class="muted" style="text-align:center;margin-top:20px">La libreria è vuota: carica i file qui sopra.</p>'}
        ${allowPdf ? '' : '<p class="helper">I PDF non sono mostrati: questo canale accetta solo immagini e video.</p>'}
      </div>
      <div class="modal-foot"><span class="muted" style="margin-right:auto">${sel.length ? `${sel.length} selezionat${sel.length === 1 ? 'o' : 'i'} · l'ordine dei clic è l'ordine delle slide` : 'Clicca i file nell\'ordine in cui vuoi le slide'}</span>
        <button class="btn" data-x>Annulla</button><button class="btn btn-primary" id="pickOk" ${sel.length ? '' : 'disabled'}>Aggiungi ${sel.length || ''}</button></div>`;
    $$('[data-x]', md).forEach((b) => b.onclick = close);
    $$('[data-pick]', md).forEach((t) => t.onclick = () => { const i = sel.indexOf(t.dataset.pick); i >= 0 ? sel.splice(i, 1) : sel.push(t.dataset.pick); draw(); });
    bindDropzone(md, (done) => { for (const m of done) if (allowPdf || m.kind !== 'pdf') sel.push(m.id); draw(); });
    $('#pickOk', md).onclick = () => {
      for (const id of sel) { const m = S.media.find((x) => x.id === id); if (m) ED.draft.media[id] = m; }
      ED.draft.channels[channel].media.push(...sel);
      ED.dirty = true; close(); renderEditorKeep();
    };
  };
  draw();
  document.body.append(ov, md);
}

// ---------------- anteprime ----------------
function fmtText(t, cls) {
  return esc(t).replace(/(?<!&)(#[\p{L}\p{N}_]+)/gu, `<span class="tag">$1</span>`).replace(/(@[\w.]+)/g, `<span class="tag">$1</span>`);
}
function account(c) {
  const a = S.status?.connections?.[c] || {};
  const name = c === 'linkedin' ? (a.account || 'Fabio Fregoni') : (a.account || '@fabiofregoni').replace(/^@/, '');
  return { name, pic: a.picture };
}
function renderPreview() {
  const box = $('#edPrev'); if (!box) return;
  const d = ED.draft;
  const on = CH.filter((c) => d.channels[c].enabled);
  if (!on.length) { box.innerHTML = '<div class="pv-empty">Attiva almeno un canale per vedere l\'anteprima</div>'; return; }
  const when = d.date ? `${fmt(d.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${d.time}` : '';
  box.innerHTML = on.map((c) => `<div class="prev-label">${CH_NAME[c]} · ${when}</div>${({ linkedin: pvLinkedin, instagram: pvInstagram, threads: pvThreads, story: pvStory })[c](d.channels[c])}`).join('');
  $$('.carousel', box).forEach(bindCarousel);
  $$('[data-more]', box).forEach((b) => b.onclick = () => { b.parentElement.innerHTML = b.parentElement.dataset.full; });
}
function avatarHtml(a, round = true) {
  return `<div class="avatar" style="${a.pic ? `background-image:url('${esc(a.pic)}');background-size:cover` : ''}">${a.pic ? '' : esc(a.name.replace('@', '')[0]?.toUpperCase() || 'F')}</div>`;
}
function pvLinkedin(ch) {
  const a = account('linkedin');
  const ms = ch.media.map(mediaById).filter(Boolean);
  const full = fmtText(ch.text);
  const cut = ch.text.length > 210 ? `${fmtText(ch.text.slice(0, 210))}… <span class="more-btn" data-more>altro</span>` : full;
  let media = '';
  if (ms[0]?.kind === 'pdf') media = `<div class="pv-doc"><iframe src="${ms[0].url}#toolbar=0&navpanes=0&view=FitH" loading="lazy" title="PDF"></iframe><div class="doc-bar"><span>${esc(ms[0].name.replace(/\.pdf$/i, ''))}</span><span>Documento PDF</span></div></div>`;
  else if (ms[0]?.kind === 'video') media = `<video src="${ms[0].url}" controls muted playsinline></video>`;
  else if (ms.length === 1) media = `<img src="${ms[0].url}" alt="">`;
  else if (ms.length > 1) media = `<div class="grid2">${ms.slice(0, 4).map((m) => `<img src="${m.url}" alt="">`).join('')}</div>`;
  return `<div class="pv"><div class="pv-head">${avatarHtml(a)}<div><b>${esc(a.name)}</b><small>Ora · 🌐</small></div></div>
    <div class="pv-text" data-full="${esc(full)}">${cut || '<span style="color:#aaa">Il testo del post apparirà qui…</span>'}</div>
    <div class="pv-media">${media}</div>
    <div class="pv-foot"><span>👍 Consiglia</span><span>💬 Commenta</span><span>🔁 Diffondi</span><span>✈️ Invia</span></div></div>`;
}
function slideHtml(m) {
  return `<div class="slide">${m.kind === 'video' ? `<video src="${m.url}" muted playsinline loop controls></video>` : `<img src="${m.url}" alt="">`}</div>`;
}
function pvInstagram(ch) {
  const a = account('instagram');
  const ms = ch.media.map(mediaById).filter((m) => m && m.kind !== 'pdf');
  const reel = ms.length === 1 && ms[0].kind === 'video';
  const full = fmtText(ch.text);
  const short = ch.text.length > 125 ? `${fmtText(ch.text.slice(0, 125))}… <span class="more-btn" data-more>altro</span>` : full;
  return `<div class="pv ig"><div class="pv-head"><div class="avatar"><span style="${a.pic ? `background-image:url('${esc(a.pic)}')` : ''}"></span></div><b>${esc(a.name)}</b></div>
    ${ms.length ? `<div class="carousel" data-i="0" style="${reel ? 'aspect-ratio:9/16' : ''}"><div class="track">${ms.map(slideHtml).join('')}</div>
      ${reel ? '<span class="reel-badge">▶ Reel</span>' : ''}
      ${ms.length > 1 ? `<button class="nav l">‹</button><button class="nav r">›</button><span class="cnt">1/${ms.length}</span>` : ''}</div>` : '<div class="pv-empty" style="aspect-ratio:4/5;display:grid;place-items:center;background:#FAFAFA">Aggiungi un\'immagine o un video</div>'}
    <div class="ig-icons">♡ 💬 ➤ ${ms.length > 1 ? `<div class="ig-dots" style="flex:1;padding:6px 0 0">${ms.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}</div>
    <div class="pv-text" data-full="<b>${esc(a.name)}</b>${esc(full)}"><b>${esc(a.name)}</b>${short || '<span style="color:#aaa">Didascalia…</span>'}</div></div>`;
}
function pvThreads(ch) {
  const a = account('threads');
  const ms = ch.media.map(mediaById).filter((m) => m && m.kind !== 'pdf');
  const mediaHtml = ms.length === 1 ? (ms[0].kind === 'video' ? `<video src="${ms[0].url}" controls muted playsinline style="width:100%"></video>` : `<img src="${ms[0].url}" alt="" style="width:100%">`)
    : ms.length > 1 ? `<div class="hscroll">${ms.map((m) => (m.kind === 'video' ? `<video src="${m.url}" muted playsinline></video>` : `<img src="${m.url}" alt="">`)).join('')}</div>` : '';
  return `<div class="pv th"><div class="pv-head">${avatarHtml(a)}<div><b>${esc(a.name)}</b><small>ora</small></div></div>
    <div class="pv-text">${fmtText(ch.text) || '<span style="color:#aaa">Il testo apparirà qui…</span>'}</div>
    ${mediaHtml ? `<div class="pv-media">${mediaHtml}</div>` : ''}
    <div class="pv-foot" style="justify-content:flex-start;gap:22px;padding-left:49px">♡ 💬 🔁 ➤</div></div>`;
}
function pvStory(ch) {
  const a = account('instagram');
  const ms = ch.media.map(mediaById).filter((m) => m && m.kind !== 'pdf');
  if (!ms.length) return '<div class="pv ig"><div class="pv-empty" style="aspect-ratio:9/16;display:grid;place-items:center;background:#111;color:#aaa">Aggiungi immagini o video 9:16</div></div>';
  return `<div class="pv ig" style="max-width:280px"><div class="carousel story" data-i="0" style="aspect-ratio:9/16">
    <div class="story-bars">${ms.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
    <div class="story-user"><span style="${a.pic ? `background-image:url('${esc(a.pic)}')` : ''}"></span>${esc(a.name)}</div>
    <div class="track">${ms.map(slideHtml).join('')}</div>
    ${ms.length > 1 ? '<button class="nav l">‹</button><button class="nav r">›</button>' : ''}</div></div>`;
}
function bindCarousel(c) {
  const track = $('.track', c); const n = track.children.length;
  const go = (i) => {
    c.dataset.i = i = Math.max(0, Math.min(n - 1, i));
    track.style.transform = `translateX(-${i * 100}%)`;
    const cnt = $('.cnt', c); if (cnt) cnt.textContent = `${i + 1}/${n}`;
    $$('.ig-dots i', c.parentElement).forEach((d, k) => d.classList.toggle('on', k === i));
    $$('.story-bars i', c).forEach((d, k) => d.classList.toggle('on', k <= i));
  };
  $('.nav.l', c)?.addEventListener('click', () => go(Number(c.dataset.i) - 1));
  $('.nav.r', c)?.addEventListener('click', () => go(Number(c.dataset.i) + 1));
}

// ---------------- avvio ----------------
$$('.nav-item[data-nav]').forEach((b) => b.onclick = () => { if (ED?.dirty && !confirm('Chiudere senza salvare?')) return; ED = null; location.hash = b.dataset.nav; });
$('#logout').onclick = async () => { await fetch('/logout'); location.reload(); };
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if ($('.modal')) { $('.modal-ov')?.remove(); $('.modal')?.remove(); } else if (ED) tryClose(); }
});
window.addEventListener('hashchange', route);
setInterval(async () => { if (!ED && document.visibilityState === 'visible') { await loadAll(); if (['calendario', 'lista'].includes(S.view)) renderView(); else renderNavDots(); } }, 60000);
loadAll().then(route).catch((e) => toast(e.message, 'err'));
})();
