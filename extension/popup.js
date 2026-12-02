const $ = (id) => document.getElementById(id);
async function load() {
  const s = await chrome.storage.local.get({ token: '', posting: true, lastScan: null, log: [] });
  $('token').value = s.token; $('posting').checked = s.posting;
  $('last').textContent = s.lastScan ? `Ultima ricerca: ${new Date(s.lastScan).toLocaleString('it-IT')}` : 'Nessuna ricerca ancora';
  $('log').textContent = s.log.join('\n') || '—';
}
$('token').onchange = () => chrome.storage.local.set({ token: $('token').value.trim() });
$('posting').onchange = () => chrome.storage.local.set({ posting: $('posting').checked });
$('scan').onclick = async () => {
  $('scan').disabled = true; $('scan').textContent = 'Cerco… (qualche minuto, puoi chiudere)';
  chrome.runtime.sendMessage({ type: 'scan' }, () => { $('scan').disabled = false; $('scan').textContent = '🔎 Trova post adesso'; load(); });
};
$('stats').onclick = () => { $('stats').disabled = true; $('stats').textContent = 'Leggo le statistiche…'; chrome.runtime.sendMessage({ type: 'stats' }, (r) => { $('stats').disabled = false; $('stats').textContent = '📊 Aggiorna statistiche LinkedIn'; load(); }); };
$('open').onclick = () => chrome.tabs.create({ url: 'https://social.fabiofregoni.com/#commenti' });
setInterval(load, 3000); load();
