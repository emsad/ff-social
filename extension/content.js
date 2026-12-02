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

  // icone SVG costruite nodo per nodo: con Trusted Types anche DOMParser viene svuotato
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (paths, filled) => {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    if (filled) s.setAttribute('fill', 'currentColor');
    else { s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); }
    for (const d of paths) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); }
    return s;
  };
  const SPARK = ['M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9z', 'M19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z'];
  const PEN = ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'];
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  function bar(ed) {
    const el = mk('div', 'ffr-bar');
    const top = mk('div', 'ffr-top');
    const main = mk('button', 'ffr-main'); main.type = 'button'; main.dataset.tone = '';
    main.append(svg(SPARK, true), mk('span', '', 'Genera commento'));
    const pen = mk('button', 'ffr-icon'); pen.type = 'button'; pen.title = 'Dai un\'istruzione (es. più corto, cita il punto 2)';
    pen.append(svg(PEN), mk('span', '', 'Istruzione'));
    top.append(main, pen);
    const tones = mk('div', 'ffr-tones');
    tones.append(mk('span', 'ffr-label', 'Tono'));
    for (const [k, l] of TONES.slice(1)) { const b = mk('button', 'ffr-chip', l); b.type = 'button'; b.dataset.tone = k; b.title = `Rigenera con tono ${l.toLowerCase()}`; tones.append(b); }
    const iw = mk('div', 'ffr-instr-wrap');
    const input = mk('input'); input.type = 'text'; input.placeholder = 'Istruzione: es. più corto, cita il punto 2, chiudi con una domanda…';
    iw.append(input, mk('kbd', '', '↵ Invio'));
    const msg = mk('div', 'ffr-msg');
    el.append(top, tones, iw, msg);

    pen.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); iw.classList.toggle('ffr-open'); pen.classList.toggle('ffr-on'); if (iw.classList.contains('ffr-open')) input.focus(); });
    const say = (t, err) => { msg.textContent = t; msg.className = `ffr-msg ffr-show${err ? ' ffr-err' : ''}`; };

    async function run(b) {
      const li = postOf(ed);
      if (!li) return say('Non trovo il post da commentare', true);
      const all = el.querySelectorAll('button');
      all.forEach((x) => { x.disabled = true; });
      const keep = [...b.childNodes];
      const spin = mk('span', 'ffr-spin');
      if (b === main) { b.replaceChildren(spin, mk('span', '', 'Scrivo…')); } else { b.replaceChildren(spin); }
      say('');
      msg.className = 'ffr-msg';
      try {
        const post = await readPost(li);
        if (!post.text) throw new Error('Testo del post non trovato');
        const previous = ed.innerText.trim();
        const r = await (window.__ffrSend || chrome.runtime.sendMessage)({ type: 'compose', payload: { ...post, tone: b.dataset.tone, instruction: input.value, previous } });
        if (!r || r.error) throw new Error(r?.error || 'Nessuna risposta: ricarica la pagina');
        setText(ed, r.comment);
        el.querySelectorAll('.ffr-chip').forEach((x) => x.classList.toggle('ffr-on', x === b));
        say('Rileggilo e premi Commenta quando ti convince');
      } catch (err) {
        say(err.message, true);
      } finally {
        b.replaceChildren(...keep);
        all.forEach((x) => { x.disabled = false; });
      }
    }
    el.addEventListener('click', (e) => {
      const b = e.target.closest('.ffr-main, .ffr-chip');
      if (!b || !el.contains(b)) return;
      e.preventDefault(); e.stopPropagation();
      run(b);
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); run(main); } });
    return el;
  }

  const bars = new WeakMap();
  function scan() {
    for (const ed of document.querySelectorAll('div[contenteditable="true"][role="textbox"]')) {
      const label = ed.getAttribute('aria-label') || '';
      if (!/comment|rispost|reply/i.test(label)) continue;
      const old = bars.get(ed);
      if (old && old.isConnected) continue;
      // la barra va subito sotto il riquadro arrotondato del commento (fuori dal box)
      let row = ed;
      while (row && row !== document.body && !row.querySelector('button[aria-label*="emoji" i]')) row = row.parentElement;
      let box = row;
      for (let e = row, i = 0; e && i < 4; e = e.parentElement, i++) {
        const cs = getComputedStyle(e);
        if (parseFloat(cs.borderTopWidth) >= 1 && parseFloat(cs.borderTopLeftRadius) >= 12) { box = e; break; }
      }
      row = box && box !== document.body ? box : (ed.closest('[data-testid="ui-core-tiptap-text-editor-wrapper"]') || ed.parentElement);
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
