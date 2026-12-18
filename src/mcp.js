import * as DB from './db.js';
import * as S from './posts.js';
import * as E from './engage.js';
import * as YT from './youtube.js';
import * as TT from './tiktok.js';
import { localToUtcIso, utcToLocal, HttpError } from './util.js';

const SUPPORTED = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const INSTRUCTIONS = `FF Social è il pannello di programmazione post di Fabio Fregoni (LinkedIn profilo personale, Instagram professionale, Threads).
Flusso tipico: 1) carica i media (carica_media_da_url, carica_media_base64, oppure via HTTP: POST ${S.BASE_URL}/api/media con header "Authorization: Bearer <token>" e "X-Filename: nome.ext", body = file binario) 2) crea_post con data/ora in ora italiana, testo e media per ciascun canale 3) verifica con lista_post.
Regole: LinkedIn → carosello = 1 PDF da solo; oppure 1-20 immagini; oppure 1 video. Instagram → 1 immagine JPEG, carosello 2-10 JPEG/video, oppure 1 video = Reel. Storia Instagram (canale "storia") → solo media, 1-10 immagini JPEG/video 9:16, una storia per elemento. Threads → testo (max 500 caratteri), 1 immagine/video, o carosello 2-20. Niente PDF su Instagram e Threads. Testi scritti in prima persona singolare.
Stato "scheduled" = programmato (esce da solo all'orario). "draft" = bozza da approvare. Le date sono sempre in ora italiana (Europe/Rome), formato "AAAA-MM-GG HH:MM".`;

const channelSchema = (desc) => ({
  type: 'object',
  description: desc,
  properties: {
    testo: { type: 'string', description: 'Testo del post / didascalia' },
    media: { type: 'array', items: { type: 'string' }, description: 'ID dei media in ordine (dalla libreria)' },
    attivo: { type: 'boolean', description: 'Pubblica su questo canale (default true se passi il canale)' },
  },
});

const postProps = {
  titolo: { type: 'string', description: 'Titolo interno (es. "Smetti di… – colori")' },
  serie: { type: 'string', description: 'Nome della serie del piano editoriale' },
  data_ora: { type: 'string', description: 'Ora italiana, "AAAA-MM-GG HH:MM"' },
  stato: { type: 'string', enum: ['programmato', 'bozza'], description: 'programmato = esce da solo; bozza = da approvare' },
  linkedin: channelSchema('Contenuto per LinkedIn'),
  instagram: channelSchema('Contenuto per Instagram'),
  threads: channelSchema('Contenuto per Threads (max 500 caratteri)'),
  storia: channelSchema('Storia Instagram: solo media (ogni immagine/video = una storia, 9:16). Il testo viene ignorato.'),
  note: { type: 'string', description: 'Note interne (fonte, idea, riferimento al piano editoriale)' },
  testo_slide: { type: 'string', description: 'Testo di tutte le slide del carosello (una riga per slide: "1. TITOLO – sottotesto"). Serve all\'AI dei commenti come contesto. Passalo sempre per i caroselli.' },
};

const TOOLS = [
  { name: 'stato_connessioni', description: 'Stato di LinkedIn, Instagram e Threads: collegati, account, scadenza token. Da controllare a inizio lavoro.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  {
    name: 'lista_post', description: 'Elenca i post in un intervallo di date (ora italiana).',
    inputSchema: { type: 'object', properties: {
      dal: { type: 'string', description: 'AAAA-MM-GG (incluso)' }, al: { type: 'string', description: 'AAAA-MM-GG (incluso)' },
      stato: { type: 'string', enum: ['draft', 'scheduled', 'published', 'partial', 'failed'] },
    } }, annotations: { readOnlyHint: true },
  },
  { name: 'dettaglio_post', description: 'Tutti i dettagli di un post (testi, media, esiti, metriche).', inputSchema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] }, annotations: { readOnlyHint: true } },
  { name: 'crea_post', description: 'Crea un post (programmato o bozza) su LinkedIn, Instagram e/o Threads. Includi solo i canali da usare.', inputSchema: { type: 'object', properties: postProps, required: ['data_ora'] } },
  { name: 'modifica_post', description: 'Modifica un post esistente: passa solo i campi da cambiare.', inputSchema: { type: 'object', properties: { id: { type: 'integer' }, ...postProps }, required: ['id'] } },
  { name: 'elimina_post', description: 'Elimina un post (non lo cancella dai social se già pubblicato).', inputSchema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] }, annotations: { destructiveHint: true } },
  { name: 'pubblica_ora', description: 'Pubblica subito un post (o riprova i canali falliti).', inputSchema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] } },
  { name: 'carica_media_da_url', description: 'Scarica un file da un URL pubblico e lo aggiunge alla libreria media.', inputSchema: { type: 'object', properties: { url: { type: 'string' }, nome: { type: 'string', description: 'Nome file con estensione' } }, required: ['url'] } },
  { name: 'carica_media_base64', description: 'Carica un file piccolo (< 8 MB) passato in base64.', inputSchema: { type: 'object', properties: { nome: { type: 'string', description: 'Nome con estensione, es. slide-01.jpg' }, base64: { type: 'string' } }, required: ['nome', 'base64'] } },
  { name: 'lista_media', description: 'Elenca i media della libreria (più recenti prima).', inputSchema: { type: 'object', properties: { limite: { type: 'integer' }, cerca: { type: 'string' } } }, annotations: { readOnlyHint: true } },
  {
    name: 'lista_commenti', description: 'Commenti e risposte ricevuti su Instagram e Threads. stato: todo (da gestire = nuovi + bozze), new, draft, replied, hidden, ignored. Sincronizza prima se serve.',
    inputSchema: { type: 'object', properties: { stato: { type: 'string', enum: ['todo', 'new', 'draft', 'replied', 'hidden', 'ignored'] }, canale: { type: 'string', enum: ['instagram', 'threads'] }, sincronizza: { type: 'boolean', description: 'Scarica prima i commenti nuovi dai social' } } },
  },
  { name: 'prepara_risposta', description: 'Salva una BOZZA di risposta a un commento (non la pubblica). Fabio la approva dall\'inbox. Prima persona singolare, tono di Fabio.', inputSchema: { type: 'object', properties: { id: { type: 'string' }, testo: { type: 'string' }, nota: { type: 'string', description: 'Nota per Fabio (perché questa risposta, dubbi)' } }, required: ['id', 'testo'] } },
  { name: 'invia_risposta', description: 'Pubblica la risposta a un commento. Usalo SOLO se Fabio ha approvato esplicitamente quel testo.', inputSchema: { type: 'object', properties: { id: { type: 'string' }, testo: { type: 'string', description: 'Se vuoto usa la bozza salvata' } }, required: ['id'] } },
  { name: 'nascondi_commento', description: 'Nasconde (o rende di nuovo visibile) un commento: spam, insulti, commenti offensivi. Non lo elimina.', inputSchema: { type: 'object', properties: { id: { type: 'string' }, nascondi: { type: 'boolean', description: 'default true' }, motivo: { type: 'string' } }, required: ['id'] } },
  { name: 'ignora_commento', description: 'Segna un commento come gestito senza rispondere (emoji, ringraziamenti brevi…).', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'statistiche', description: 'Riepilogo statistiche dei post pubblicati negli ultimi N giorni (Instagram e Threads), con classifica per interazioni.', inputSchema: { type: 'object', properties: { giorni: { type: 'integer', description: 'default 30' } } }, annotations: { readOnlyHint: true } },
  { name: 'importa_statistiche_linkedin', description: 'Fabio incolla il testo della pagina "Analisi dei post" di LinkedIn: riconosce i numeri e capisce da solo a quale post si riferiscono.', inputSchema: { type: 'object', properties: { testo: { type: 'string' }, id: { type: 'integer', description: 'Facoltativo: ID del post se già noto' } }, required: ['testo'] } },
  { name: 'promemoria_linkedin', description: 'Post LinkedIn di cui aggiornare le statistiche (1, 3, 7 giorni) e follower da aggiornare.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'statistiche_linkedin', description: 'Salva le statistiche di un post LinkedIn lette a mano da Fabio (LinkedIn non le dà via API).', inputSchema: { type: 'object', properties: { id: { type: 'integer' }, impressioni: { type: 'integer' }, reazioni: { type: 'integer' }, commenti: { type: 'integer' }, condivisioni: { type: 'integer' } }, required: ['id'] } },
  { name: 'statistiche_youtube', description: 'Statistiche dei video YouTube (caricati a mano in YouTube Studio): visualizzazioni, percentuale media vista, durata media, iscritti guadagnati, quota di spettatori non iscritti. Con aggiorna=true rilegge prima i dati da YouTube.', inputSchema: { type: 'object', properties: { giorni: { type: 'integer', description: 'default 30' }, aggiorna: { type: 'boolean' } } }, annotations: { readOnlyHint: true } },
  { name: 'salva_statistiche_tiktok', description: 'Salva i numeri dei video TikTok letti da TikTok Studio (TikTok non ha API per questo account). Un elemento per video; i campi non letti si lasciano vuoti e restano quelli di prima. Facoltativo: follower attuali del profilo.', inputSchema: { type: 'object', properties: { follower: { type: 'integer' }, video: { type: 'array', items: { type: 'object', properties: { id: { type: 'string', description: 'ID del video (numero nell\'URL)' }, url: { type: 'string' }, titolo: { type: 'string' }, pubblicato: { type: 'string', description: 'AAAA-MM-GG HH:MM ora italiana' }, durata_s: { type: 'number' }, visualizzazioni: { type: 'integer' }, mi_piace: { type: 'integer' }, commenti: { type: 'integer' }, condivisioni: { type: 'integer' }, salvataggi: { type: 'integer' }, tempo_medio_s: { type: 'number' }, visto_fino_alla_fine_pct: { type: 'number' }, da_per_te_pct: { type: 'number', description: '% di visualizzazioni dalla pagina Per te' }, nuovi_spettatori_pct: { type: 'number' }, follower_guadagnati: { type: 'integer' } } } } }, required: ['video'] } },
  { name: 'statistiche_tiktok', description: 'Numeri dei video TikTok salvati (letti da TikTok Studio).', inputSchema: { type: 'object', properties: { giorni: { type: 'integer', description: 'default 30' } } }, annotations: { readOnlyHint: true } },
  { name: 'aggiorna_metriche', description: 'Aggiorna le metriche di un post pubblicato (Instagram e Threads: views, like, commenti, condivisioni…).', inputSchema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] } },
];

function toInternal(args, current) {
  const out = {};
  if ('titolo' in args) out.title = args.titolo;
  if ('serie' in args) out.series = args.serie;
  if ('note' in args) out.notes = args.note;
  if ('testo_slide' in args) out.slides_text = args.testo_slide;
  if ('data_ora' in args) out.scheduled_at = localToUtcIso(args.data_ora);
  if ('stato' in args) out.status = args.stato === 'bozza' ? 'draft' : 'scheduled';
  if ('storia' in args) { args = { ...args, story: args.storia }; }
  if ('linkedin' in args || 'instagram' in args || 'threads' in args || 'story' in args) {
    const ch = current ? structuredClone(current.channels) : DB.normalizeChannels({});
    for (const c of ['linkedin', 'instagram', 'threads', 'story']) {
      if (!(c in args)) continue;
      const a = args[c] || {};
      ch[c] = {
        enabled: a.attivo !== undefined ? !!a.attivo : true,
        text: 'testo' in a ? a.testo : ch[c].text,
        media: 'media' in a ? a.media : ch[c].media,
      };
    }
    out.channels = ch;
  }
  return out;
}

function brief(p) {
  const o = S.postOut(p);
  return {
    id: o.id, titolo: o.title, serie: o.series, stato: o.status_label, data_ora: o.scheduled_local,
    linkedin: o.channels.linkedin.enabled ? { testo: o.channels.linkedin.text.slice(0, 120), media: o.channels.linkedin.media.length, esito: o.results.linkedin || null } : null,
    instagram: o.channels.instagram.enabled ? { testo: o.channels.instagram.text.slice(0, 120), media: o.channels.instagram.media.length, esito: o.results.instagram || null } : null,
    threads: o.channels.threads.enabled ? { testo: o.channels.threads.text.slice(0, 120), media: o.channels.threads.media.length, esito: o.results.threads || null } : null,
    storia: o.channels.story.enabled ? { media: o.channels.story.media.length, esito: o.results.story || null } : null,
  };
}

async function callTool(name, a = {}) {
  switch (name) {
    case 'stato_connessioni': {
      const s = S.connectionStatus();
      for (const k of Object.keys(s)) {
        if (s[k].expires_at) {
          s[k].scade_il = utcToLocal(s[k].expires_at);
          s[k].giorni_rimasti = Math.floor((new Date(s[k].expires_at) - Date.now()) / 86400000);
        }
      }
      return s;
    }
    case 'lista_post': {
      const from = a.dal ? localToUtcIso(`${a.dal} 00:00`) : undefined;
      const to = a.al ? new Date(new Date(localToUtcIso(`${a.al} 00:00`)).getTime() + 86400000).toISOString() : undefined;
      return DB.listPosts({ from, to, status: a.stato }).map(brief);
    }
    case 'dettaglio_post': {
      const p = DB.getPost(a.id); if (!p) throw new HttpError(404, 'Post non trovato');
      return S.postOut(p);
    }
    case 'crea_post': {
      const input = toInternal({ stato: 'programmato', ...a });
      const p = S.createPost(input);
      return { creato: brief(p), link: `${S.BASE_URL}/#post/${p.id}` };
    }
    case 'modifica_post': {
      const cur = DB.getPost(a.id); if (!cur) throw new HttpError(404, 'Post non trovato');
      return { aggiornato: brief(S.editPost(a.id, toInternal(a, cur))) };
    }
    case 'elimina_post': {
      if (!DB.getPost(a.id)) throw new HttpError(404, 'Post non trovato');
      DB.deletePost(a.id); return { eliminato: a.id };
    }
    case 'pubblica_ora': return brief(await S.publishPost(a.id));
    case 'carica_media_da_url': return S.saveFromUrl(a.url, a.nome);
    case 'carica_media_base64': return S.saveFromBase64(a.base64, a.nome);
    case 'lista_media': {
      let list = DB.listMedia(500).map(S.mediaOut);
      if (a.cerca) list = list.filter((m) => m.name.toLowerCase().includes(String(a.cerca).toLowerCase()));
      return list.slice(0, a.limite || 50);
    }
    case 'lista_commenti': {
      if (a.sincronizza) await E.tick({ force: true });
      const list = E.listComments({ status: a.stato || 'todo', channel: a.canale });
      return {
        conteggi: E.commentCounts(),
        commenti: list.map((c) => ({ id: c.id, canale: c.channel, post: c.post_id ? `#${c.post_id} ${DB.getPost(c.post_id)?.title || ''}` : null, utente: c.username, testo: c.text, data: utcToLocal(c.timestamp), risposta_a: c.parent_id, stato: c.status, bozza: c.draft || null, nascosto: c.hidden })),
      };
    }
    case 'prepara_risposta': return E.saveDraft(a.id, a.testo, a.nota);
    case 'invia_risposta': return E.reply(a.id, a.testo);
    case 'nascondi_commento': {
      const r = await E.hide(a.id, a.nascondi !== false);
      if (a.motivo) DB.log(r.post_id, r.channel, 'info', `Motivo: ${a.motivo}`);
      return r;
    }
    case 'ignora_commento': return E.setStatus(a.id, 'ignored');
    case 'statistiche': {
      const d = E.statsData(a.giorni || 30);
      const rows = d.posts.map((p) => {
        const tot = { views: 0, interazioni: 0 };
        for (const [c, x] of Object.entries(p.channels)) {
          const mm = x.metrics || {};
          tot.views += mm.views || 0;
          tot.views += mm.impressions || 0;
          tot.interazioni += (mm.likes || 0) + (mm.reactions || 0) + (mm.comments || 0) + (mm.replies || 0) + (mm.shares || 0) + (mm.saved || 0) + (mm.saves || 0) + (mm.sends || 0) + (mm.reposts || 0) + (mm.quotes || 0);
        }
        return { id: p.id, titolo: p.title, serie: p.series, pubblicato: utcToLocal(p.published_at), ...tot, canali: Object.fromEntries(Object.entries(p.channels).map(([c, x]) => [c, x.metrics])) };
      }).sort((x, y) => y.interazioni - x.interazioni);
      return { giorni: d.days, post: rows };
    }
    case 'importa_statistiche_linkedin': { const r = S.importLinkedin(a.testo, a.id); return { post: `#${r.post.id} ${r.post.title}`, numeri: r.metrics }; }
    case 'promemoria_linkedin': return S.linkedinReminders();
    case 'statistiche_linkedin': return S.setLinkedinMetrics(a.id, { impressions: a.impressioni, reactions: a.reazioni, comments: a.commenti, reposts: a.condivisioni }).metrics.linkedin;
    case 'statistiche_youtube': {
      if (a.aggiorna) await YT.tick({ force: true });
      const v = YT.listVideos(a.giorni || 30);
      return { video: v.map((x) => ({ titolo: x.title, stato: x.privacy, uscita: x.published_at ? utcToLocal(x.published_at) : null, short: !!x.is_short, durata_s: x.duration_s, visualizzazioni: x.views, mi_piace: x.likes, commenti: x.comments, percentuale_vista: x.analytics?.averageViewPercentage ?? null, durata_media_s: x.analytics?.averageViewDuration ?? null, iscritti_guadagnati: x.analytics?.subscribersGained ?? null, non_iscritti_pct: x.analytics?.unsub_pct ?? null, link: `https://youtube.com/shorts/${x.id}` })) };
    }
    case 'salva_statistiche_tiktok': {
      const r = TT.saveVideos((a.video || []).map((v) => ({ id: v.id, url: v.url, title: v.titolo, published_at: v.pubblicato ? localToUtcIso(v.pubblicato) : undefined, duration_s: v.durata_s, views: v.visualizzazioni, likes: v.mi_piace, comments: v.commenti, shares: v.condivisioni, saves: v.salvataggi, avg_watch_s: v.tempo_medio_s, full_watch_pct: v.visto_fino_alla_fine_pct, for_you_pct: v.da_per_te_pct, new_viewers_pct: v.nuovi_spettatori_pct, followers_gained: v.follower_guadagnati })));
      if (a.follower != null) E.saveFollowers('tiktok', Number(a.follower));
      return r;
    }
    case 'statistiche_tiktok': return { video: TT.listVideos(a.giorni || 30).map((x) => ({ ...x, pubblicato: x.published_at ? utcToLocal(x.published_at) : null, history: undefined })) };
    case 'aggiorna_metriche': return (await S.refreshMetrics(a.id)).metrics;
    default: throw new HttpError(404, `Strumento sconosciuto: ${name}`);
  }
}

async function handleOne(msg) {
  const { id, method, params = {} } = msg || {};
  const isNotification = id === undefined || id === null;
  try {
    let result;
    switch (method) {
      case 'initialize': {
        const v = SUPPORTED.includes(params.protocolVersion) ? params.protocolVersion : SUPPORTED[1];
        result = { protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'ff-social', title: 'FF Social', version: '1.0.0' }, instructions: INSTRUCTIONS };
        break;
      }
      case 'ping': result = {}; break;
      case 'tools/list': result = { tools: TOOLS }; break;
      case 'tools/call': {
        try {
          const data = await callTool(params.name, params.arguments || {});
          result = { content: [{ type: 'text', text: JSON.stringify(data ?? { ok: true }, null, 2) ?? 'ok' }] };
        } catch (e) {
          result = { content: [{ type: 'text', text: `Errore: ${e.message}` }], isError: true };
        }
        break;
      }
      default:
        if (isNotification) return null;
        return { jsonrpc: '2.0', id, error: { code: -32601, message: `Metodo non supportato: ${method}` } };
    }
    return isNotification ? null : { jsonrpc: '2.0', id, result };
  } catch (e) {
    return isNotification ? null : { jsonrpc: '2.0', id, error: { code: -32603, message: e.message } };
  }
}

export async function handleMcp(body) {
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(handleOne))).filter(Boolean);
    return out.length ? out : null;
  }
  return handleOne(body);
}
