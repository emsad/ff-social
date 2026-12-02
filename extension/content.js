// FF Radar – pulsanti "Genera commento" sotto i post di LinkedIn
(() => {
  if (window.__ffRadarComposer) return;
  window.__ffRadarComposer = true;
  const TONES = [['', '✨ Genera'], ['curioso', 'Curioso'], ['esperto', 'Esperto'], ['empatico', 'Empatico'], ['controcorrente', 'Controcorrente'], ['aneddoto', 'Aneddoto'], ['breve', 'Breve']];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const postOf = (ed) => {
    let li = ed.closest('[role=listitem]');
    // per le risposte ai commenti risalgo fino al post
    while (li && !/^(Post nel feed|Feed post)/.test(li.innerText) && li.parentElement) {
      const up = li.parentElement.closest('[role=listitem]');
      if (!up) break;
      li = up;
    }
    return li;
  };

  async function readPost(li) {
    const more = li.querySelector('[data-testid="expandable-text-button"]');
    if (more && /altro|more/i.test(more.innerText)) { more.click(); await sleep(350); }
    const box = li.querySelector('[data-testid="expandable-text-box"]');
    let text = box ? box.innerText : '';
    if (!text) {
      const lines = li.innerText.split('\n').map((s) => s.trim()).filter(Boolean);
      const i = lines.findIndex((l) => /^\d+\s*(min|m|h|o|g|d|sett|w|mes)\b.*•/i.test(l));
      text = lines.slice(i + 1, i + 40).join('\n');
    }
    // l'autore è l'ultimo nome prima del testo del post (prima ci può essere "Consigliato da…" o "X ha commentato")
    const names = [...li.querySelectorAll('a[href*="/in/"], a[href*="/company/"]')]
      .filter((x) => !box || (x.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING))
      .map((x) => x.innerText.trim().split('\n')[0]).filter(Boolean);
    const author = names[names.length - 1] || '';
    return { text: text.trim(), author };
  }

  function setText(ed, text) {
    ed.focus();
    document.execCommand('selectAll', false, null);
    document.execCommand('insertText', false, text);
    ed.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function bar(ed) {
    // niente innerHTML: LinkedIn usa Trusted Types e ripulisce l'HTML inserito
    const mk = (tag, props = {}) => Object.assign(document.createElement(tag), props);
    const el = mk('div', { className: 'ffr-bar' });
    for (const [k, l] of TONES) { const b = mk('button', { type: 'button', className: `ffr-chip${k ? '' : ' ffr-main'}`, textContent: l }); b.dataset.tone = k; el.append(b); }
    el.append(mk('input', { className: 'ffr-instr', type: 'text', placeholder: 'Istruzione (facoltativa): es. più corto, cita il punto 2…' }));
    el.append(mk('span', { className: 'ffr-msg' }));
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('.ffr-chip');
      if (!b) return;
      e.preventDefault(); e.stopPropagation();
      const li = postOf(ed);
      const msg = el.querySelector('.ffr-msg');
      if (!li) { msg.textContent = 'Post non trovato'; return; }
      el.querySelectorAll('.ffr-chip').forEach((x) => { x.disabled = true; });
      const label = b.textContent; b.textContent = '…';
      msg.textContent = '';
      try {
        const post = await readPost(li);
        if (!post.text) throw new Error('Testo del post non trovato');
        const previous = ed.innerText.trim();
        const r = await (window.__ffrSend || chrome.runtime.sendMessage)({ type: 'compose', payload: { ...post, tone: b.dataset.tone, instruction: el.querySelector('.ffr-instr').value, previous } });
        if (!r || r.error) throw new Error(r?.error || 'Nessuna risposta: ricarica la pagina');
        setText(ed, r.comment);
        msg.textContent = 'Controlla e premi Commenta ✓';
      } catch (err) {
        msg.textContent = `⚠️ ${err.message}`;
      } finally {
        b.textContent = label;
        el.querySelectorAll('.ffr-chip').forEach((x) => { x.disabled = false; });
      }
    });
    el.querySelector('.ffr-instr').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.querySelector('.ffr-main').click(); } });
    return el;
  }

  const bars = new WeakMap();
  function scan() {
    for (const ed of document.querySelectorAll('div[contenteditable="true"][role="textbox"]')) {
      const label = ed.getAttribute('aria-label') || '';
      if (!/comment|rispost|reply/i.test(label)) continue;
      const old = bars.get(ed);
      if (old && old.isConnected) continue;
      // la riga del commento è il primo contenitore che ha anche il pulsante emoji: la barra va subito sotto
      let row = ed;
      while (row && row !== document.body && !row.querySelector('button[aria-label*="emoji" i]')) row = row.parentElement;
      if (!row || row === document.body) row = ed.closest('[data-testid="ui-core-tiptap-text-editor-wrapper"]') || ed.parentElement;
      const b = old || bar(ed);
      row.insertAdjacentElement('afterend', b);
      bars.set(ed, b);
    }
  }
  // il feed cambia di continuo: controllo al massimo ogni 400 ms (un debounce non partirebbe mai)
  let t = null;
  new MutationObserver(() => { if (!t) t = setTimeout(() => { t = null; scan(); }, 400); }).observe(document.body, { childList: true, subtree: true });
  scan();
})();
