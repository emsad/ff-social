const $ = (id) => document.getElementById(id);
async function load() {
  const s = await chrome.storage.local.get({ token: '', posting: true, lastScan: null, log: [] });
  $('token').value = s.token; $('posting').checked = s.posting;
  $('last').textContent = s.lastScan ? `Ultima ricerca: ${new Date(s.lastScan).toLocaleString('it-IT')}` : 'Nessuna ricerca ancora';
  $('log').textContent = s.log.join('\n') || '—';
  const p = (await chrome.storage.local.get({ scanProgress: null, want: 10 }));
  if (document.activeElement !== $('want')) $('want').value = p.want;
  const P = p.scanProgress;
  if (P && (P.running || Date.now() - new Date(P.started).getTime() < 3600000)) {
    $('prog').style.display = 'block';
    $('bar').style.width = `${Math.min(100, Math.round((P.saved / P.want) * 100))}%`;
    $('progTxt').textContent = P.running ? `Trovati ${P.saved} su ${P.want} · ricerca ${P.searches}/${P.total}: "${P.last}"` : `Ultima ricerca: trovati ${P.saved} su ${P.want}`;
    $('scan').disabled = !!P.running; $('scan').textContent = P.running ? 'Cerco…' : '🔎 Trova post';
  }
}
$('token').onchange = () => chrome.storage.local.set({ token: $('token').value.trim() });
$('posting').onchange = () => chrome.storage.local.set({ posting: $('posting').checked });
$('scan').onclick = async () => {
  const want = Math.max(1, Math.min(30, Number($('want').value) || 10));
  chrome.storage.local.set({ want });
  $('scan').disabled = true; $('scan').textContent = 'Cerco… puoi chiudere questa finestra';
  chrome.runtime.sendMessage({ type: 'scan', want }, () => { load(); });
};
$('stats').onclick = () => { $('stats').disabled = true; $('stats').textContent = 'Leggo le statistiche…'; chrome.runtime.sendMessage({ type: 'stats' }, (r) => { $('stats').disabled = false; $('stats').textContent = '📊 Aggiorna statistiche LinkedIn'; load(); }); };
$('open').onclick = () => chrome.tabs.create({ url: 'https://social.fabiofregoni.com/#commenti' });
setInterval(load, 3000); load();
