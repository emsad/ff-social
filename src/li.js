// Radar LinkedIn: post del target trovati dall'estensione, bozze di commento con AI, coda di pubblicazione con limiti
import * as DB from './db.js';
import * as AI from './ai.js';
import { nowIso, HttpError } from './util.js';

const { db } = DB;
db.exec(`
CREATE TABLE IF NOT EXISTS li_targets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  urn TEXT UNIQUE,
  url TEXT NOT NULL,
  author TEXT,
  author_url TEXT,
  headline TEXT,
  followers INTEGER,
  text TEXT,
  reactions INTEGER,
  comments INTEGER,
  age_hours REAL,
  category TEXT,
  score REAL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new',
  draft TEXT,
  draft_note TEXT,
  error TEXT,
  found_at TEXT NOT NULL,
  queued_at TEXT,
  posted_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_li_status ON li_targets(status, found_at);
`);

export const DEFAULT_CATEGORIES = [
  { name: 'Titolari di PMI', keywords: ['imprenditore', 'la mia azienda', 'PMI'] },
  { name: 'Studi professionali', keywords: ['commercialista', 'studio legale', 'studio dentistico', 'architetto'] },
  { name: 'Consulenti finanziari', keywords: ['consulente finanziario', 'pianificazione finanziaria'] },
  { name: 'Coach e formatori', keywords: ['coach', 'formazione aziendale'] },
  { name: 'Marketing e personal branding', keywords: ['personal branding', 'marketing PMI', 'sito web aziendale'] },
];
export const DEFAULT_RULES = {
  min_followers: 1000, max_followers: 50000, accept_unknown_followers: true,
  max_age_hours: 48, min_reactions: 8, max_comments: 60,
  daily_limit: 8, min_gap_min: 4, max_gap_min: 9, hour_from: 8, hour_to: 20,
  skip_same_author_days: 14,
};
export const DEFAULT_COMMENT_STYLE = `Commento come Fabio Fregoni, graphic e web designer con 18 anni di esperienza, in prima persona singolare.
Obiettivo: aggiungere valore vero alla discussione e farmi notare dalle persone giuste, senza vendere.
- 2-4 frasi, massimo 450 caratteri. Italiano naturale, parlato, diretto. Do del tu all'autore se il post è informale.
- Parto da un punto preciso del post (citandolo con parole mie), poi aggiungo la mia esperienza, un esempio concreto o un punto di vista diverso legato a brand, sito, comunicazione o immagine.
- Posso chiudere con una domanda all'autore, solo se naturale.
- VIETATO: "Ottimo post", "Grazie per aver condiviso", "Sono d'accordo" come apertura, emoji a raffica (max 1), hashtag, link, autopromozione, frasi generiche valide per qualsiasi post.`;

export function config() {
  const J = (k, d) => { try { const v = DB.getSetting(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  return {
    categories: J('li_categories', DEFAULT_CATEGORIES),
    rules: { ...DEFAULT_RULES, ...J('li_rules', {}) },
    style: DB.getSetting('li_comment_style') || DEFAULT_COMMENT_STYLE,
  };
}

export function saveConfig({ categories, rules, style }) {
  if (categories) DB.setSetting('li_categories', JSON.stringify(categories));
  if (rules) DB.setSetting('li_rules', JSON.stringify({ ...DEFAULT_RULES, ...rules }));
  if (style !== undefined) DB.setSetting('li_comment_style', style);
  return config();
}

/** URL di ricerca dei contenuti LinkedIn per ogni parola chiave (ultime 24 ore, per pertinenza). */
export function searches() {
  const { categories } = config();
  const out = [];
  for (const c of categories) {
    for (const k of c.keywords || []) {
      const q = new URLSearchParams({ keywords: k, datePosted: config().rules.max_age_hours <= 24 ? '"past-24h"' : '"past-week"', sortBy: '"relevance"', origin: 'FACETED_SEARCH' });
      out.push({ category: c.name, keyword: k, url: `https://www.linkedin.com/search/results/content/?${q}` });
    }
  }
  return out;
}

const urnOf = (s) => (String(s || '').match(/urn:li:(activity|ugcPost|share):\d+/) || [])[0] || null;
const ITA = /\b(che|non|per|una|sono|della|delle|questo|questa|anche|perché|come|più|alla|nel|degli|gli|il|di|e)\b/gi;
export function isItalian(t) { const w = String(t).split(/\s+/).length; return w > 15 && ((String(t).match(ITA) || []).length / w) > 0.08; }
export function activityUrl(authorUrl) {
  const m = String(authorUrl || '').match(/linkedin\.com\/(in|company)\/([^/?#]+)/);
  if (!m) return null;
  return m[1] === 'in' ? `https://www.linkedin.com/in/${m[2]}/recent-activity/all/` : `https://www.linkedin.com/company/${m[2]}/posts/`;
}

function passes(c, rules) {
  if (!c.urn || !c.text || c.text.length < 120) return 'testo troppo corto';
  if (!c.activity_url) return 'autore senza profilo';
  if (!isItalian(c.text)) return 'non in italiano';
  if (c.followers != null) {
    if (c.followers < rules.min_followers) return 'pochi follower';
    if (c.followers > rules.max_followers) return 'troppi follower';
  } else if (!rules.accept_unknown_followers) return 'follower sconosciuti';
  if (c.age_hours != null && c.age_hours > rules.max_age_hours) return 'post vecchio';
  if ((c.reactions ?? 0) < rules.min_reactions) return 'poche reazioni';
  if ((c.comments ?? 0) > rules.max_comments) return 'troppi commenti';
  if (/(cerchiamo|stiamo cercando|assum(iamo|endo|e)\b|#assum|#hiring|we.?re hiring|offerta di lavoro|posizione aperta|cerco candidat|ricerca in corso|alla ricerca di (figure|un|una|personale)|invia(te)? il (tuo )?cv|candidatur|condoglianze|lutto|riposa in pace|webinar gratuito|iscriviti|link in bio)/i.test(c.text)) return 'tema escluso';
  return null;
}

function score(c) {
  const age = Math.max(0.5, c.age_hours ?? 12);
  const velocity = (c.reactions || 0) / age;                 // reazioni all'ora
  const room = Math.max(0, 1 - (c.comments || 0) / 60);      // spazio nei commenti
  const reach = c.followers ? Math.log10(c.followers) : 3.5;
  return Math.round((velocity * 2 + reach * 3) * (0.5 + room) * 10) / 10;
}

/** Riceve i post trovati dall'estensione, filtra, salva e prepara le bozze. */
export async function addCandidates(list = []) {
  const { rules } = config();
  const res = { received: list.length, saved: 0, skipped: {} };
  const since = new Date(Date.now() - rules.skip_same_author_days * 86400000).toISOString();
  for (const raw of list) {
    const c = { ...raw, urn: urnOf(raw.urn || raw.url) || raw.key || null, activity_url: activityUrl(raw.author_url) };
    const why = passes(c, rules);
    if (why) { res.skipped[why] = (res.skipped[why] || 0) + 1; continue; }
    if (db.prepare('SELECT 1 FROM li_targets WHERE urn = ?').get(c.urn)) { res.skipped.duplicato = (res.skipped.duplicato || 0) + 1; continue; }
    if (c.author_url && db.prepare("SELECT 1 FROM li_targets WHERE author_url = ? AND status IN ('queued','posting','posted') AND found_at > ?").get(c.author_url, since)) {
      res.skipped['autore già commentato'] = (res.skipped['autore già commentato'] || 0) + 1; continue;
    }
    const now = nowIso();
    db.prepare(`INSERT INTO li_targets(urn, url, author, author_url, headline, followers, text, reactions, comments, age_hours, category, score, status, found_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      c.urn, c.urn.startsWith('urn:') ? `https://www.linkedin.com/feed/update/${c.urn}/` : c.activity_url, c.author || '', c.author_url || null, c.headline || '', c.followers ?? null,
      String(c.text).slice(0, 4000), c.reactions ?? 0, c.comments ?? 0, c.age_hours ?? null, c.category || '', score(c), 'new', now, now,
    );
    res.saved++;
  }
  if (res.saved) DB.log(null, 'linkedin', 'info', `Radar: ${res.saved} post nuovi del target`);
  draftPending().catch((e) => DB.log(null, 'linkedin', 'error', `Radar bozze: ${e.message}`));
  return res;
}

export const TONES = {
  curioso: 'Tono CURIOSO: parto da un dettaglio del post che mi incuriosisce davvero e faccio UNA domanda specifica all\'autore, che lo inviti a raccontare di più. Niente domande generiche.',
  esperto: 'Tono ESPERTO/PROFESSIONALE: aggiungo un dato pratico, un metodo o un errore tipico che vedo nel mio lavoro su brand e siti. Concreto, sicuro, mai saccente.',
  empatico: 'Tono EMPATICO: riconosco la fatica o la situazione che l\'autore descrive, la collego a un momento simile vissuto con un mio cliente. Caldo ma non sdolcinato.',
  controcorrente: 'Tono CONTROCORRENTE: rispetto il post ma aggiungo una sfumatura diversa o un "sì, però…" ragionato, che apra una discussione. Mai polemico, mai offensivo.',
  aneddoto: 'Tono ANEDDOTO: racconto in 2 frasi un episodio reale e specifico del mio lavoro (cliente, progetto, errore) che si collega al post, poi chiudo con una riflessione breve.',
  breve: 'Tono BREVE: massimo 2 frasi, 200 caratteri. Una osservazione netta e personale, niente giri di parole.',
};
const NO_AI = `REGOLE ANTI-AI (obbligatorie, il commento deve sembrare scritto a mano da me sul telefono):
- Niente trattini lunghi "—" o "–": uso punti e virgole.
- Niente costruzioni "Non è X, è Y", niente elenchi di tre aggettivi.
- Frasi vietate: "Assolutamente", "Davvero interessante", "Spunto prezioso", "In un mondo in cui", "Fa riflettere", "Esattamente!", "Ti dico la verità", "Mi colpisce", "Mi interessa capire il tuo punto di vista", "Che ne pensi?", "Grazie per aver condiviso".
- Non aprire ripetendo o parafrasando il post ("Parli di…", "Hai ragione quando dici…"): chi legge l'ha appena letto. Entra subito nel mio punto.
- Frasi di lunghezza diversa, tono parlato e naturale, nessuna chiusura motivazionale.
- Se chiudo con una domanda, deve essere specifica sul contenuto del post, a cui l'autore abbia voglia di rispondere, così la conversazione continua.
- MAI inventare fatti, dati, percentuali, nomi di aziende, prodotti, personaggi o episodi. Se citi un brand o un esempio deve essere reale e famoso; se non sei sicuro, parla della mia esperienza da designer in modo generico ("un cliente", "un'azienda che seguo").`;

export async function draftOne(id, tone) {
  const t = db.prepare('SELECT * FROM li_targets WHERE id = ?').get(id);
  if (!t) throw new HttpError(404, 'Post non trovato');
  const cfg = AI.config();
  if (!cfg.key) throw new Error('Chiave OpenRouter mancante (Connessioni)');
  const { style } = config();
  const toneTxt = TONES[tone] ? `\n\nTONO RICHIESTO:\n${TONES[tone]}` : '';
  const r = await AI.complete({ ...cfg, temperature: 0.9 }, `Scrivi il commento a un post LinkedIn.\n\nSTILE E REGOLE:\n${style}${toneTxt}\n\n${NO_AI}\n\nRispondi SOLO con JSON: {"comment":"…","note":"perché questo commento, max 12 parole","relevant":true|false}. relevant=false se il post non c'entra nulla con business, comunicazione, marketing, brand, siti o AI nel lavoro.`,
    `Autore: ${t.author}${t.headline ? ` — ${t.headline}` : ''}${t.followers ? ` (${t.followers} follower)` : ''}\nCategoria target: ${t.category}\n\nPOST:\n"""${t.text}"""`);
  const comment = String(r.comment || '').trim().replace(/\s*[—–]\s*/g, ', ').slice(0, 1200);
  db.prepare("UPDATE li_targets SET draft=?, draft_note=?, status=?, updated_at=? WHERE id=?")
    .run(comment, `🤖 ${tone && TONES[tone] ? `[${tone}] ` : ''}${r.note || ''}`, r.relevant === false ? 'skipped' : 'ready', nowIso(), id);
  return getTarget(id);
}

/** Commento al volo per un post che sto guardando nel feed (estensione → pulsante sotto il post). */
const BANNED = /\b(mi colpisce|ti dico la verità|come hai detto|parli di|hai ragione quando|grazie per aver condiviso|che ne pensi|mi interessa capire|davvero interessante|spunto prezioso|fa riflettere|assolutamente|in un mondo in cui)/i;

export async function compose({ text, author = '', headline = '', tone = '', instruction = '', previous = '' }) {
  if (!String(text || '').trim()) throw new HttpError(400, 'Testo del post mancante');
  const cfg = AI.config();
  if (!cfg.key) throw new HttpError(400, 'Chiave OpenRouter mancante (FF Social → Connessioni)');
  const { style } = config();
  const toneTxt = TONES[tone] ? `\n\nTONO RICHIESTO:\n${TONES[tone]}` : '';
  const instr = String(instruction || '').trim() ? `\n\nISTRUZIONE DI FABIO PER QUESTO COMMENTO (ha la priorità):\n${String(instruction).slice(0, 400)}` : '';
  const prev = String(previous || '').trim() ? `\n\nVERSIONE PRECEDENTE (scrivine una diversa${instr ? ", seguendo l'istruzione" : ''}):\n${String(previous).slice(0, 1200)}` : '';
  const sys = `Scrivi il commento a un post LinkedIn.\n\nSTILE E REGOLE:\n${style}${toneTxt}\n\n${NO_AI}${instr}\n\nRispondi SOLO con JSON: {"comment":"…"}.`;
  const user = `Autore: ${author}${headline ? ` (${headline})` : ''}\n\nPOST:\n<<<\n${String(text).slice(0, 4000)}\n>>>${prev}`;
  // i modelli piccoli ignorano spesso i divieti: controllo e, se serve, rigenero (max 2 volte)
  let comment = '';
  for (let i = 0; i < 3; i++) {
    const r = await AI.complete({ ...cfg, temperature: 0.9 }, sys, user + (i ? `\n\nATTENZIONE: la versione precedente usava frasi vietate (${BANNED.exec(comment)?.[0]}). Riscrivila senza.` : ''));
    comment = String(r.comment || '').trim().replace(/\s*[—–]\s*/g, ', ').slice(0, 1200);
    BANNED.lastIndex = 0;
    if (!BANNED.test(comment)) break;
    BANNED.lastIndex = 0;
  }
  if (!comment) throw new HttpError(502, "L'AI non ha restituito un commento, riprova");
  DB.log(null, 'linkedin', 'info', `Radar: commento generato nel feed per ${author || 'un post'}`);
  return { comment };
}

let drafting = false;
export async function draftPending(limit = 15) {
  if (drafting) return;
  drafting = true;
  try {
    const rows = db.prepare("SELECT id FROM li_targets WHERE status = 'new' ORDER BY score DESC LIMIT ?").all(limit);
    for (const { id } of rows) {
      try { await draftOne(id); } catch (e) {
        db.prepare("UPDATE li_targets SET error=?, updated_at=? WHERE id=?").run(e.message, nowIso(), id);
        if (/OpenRouter (401|402|403)|mancante/.test(e.message)) break;
      }
    }
  } finally { drafting = false; }
}

/** L'estensione aggiorna i follower letti dalla pagina Attività dell'autore e ri-applica la regola. */
export function setFollowers(list = []) {
  const { rules } = config();
  let removed = 0;
  for (const { author_url, followers } of list) {
    if (!author_url || followers == null) continue;
    db.prepare("UPDATE li_targets SET followers=? WHERE author_url=? AND status IN ('new','ready')").run(followers, author_url);
    if (followers < rules.min_followers || followers > rules.max_followers) {
      removed += db.prepare("UPDATE li_targets SET status='skipped', draft_note='Fuori dalla fascia di follower' WHERE author_url=? AND status IN ('new','ready')").run(author_url).changes;
    }
  }
  return { removed };
}
export function needFollowers(limit = 10) {
  return db.prepare("SELECT DISTINCT author_url FROM li_targets WHERE followers IS NULL AND status IN ('new','ready') AND author_url IS NOT NULL ORDER BY score DESC LIMIT ?").all(limit).map((r) => ({ author_url: r.author_url, activity_url: activityUrl(r.author_url) }));
}

export function getTarget(id) {
  return db.prepare('SELECT * FROM li_targets WHERE id = ?').get(id) || null;
}

export function listTargets({ status, days = 3 } = {}) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const where = ['found_at > ?']; const args = [since];
  if (status === 'todo') where.push("status IN ('new','ready')");
  else if (status) { where.push('status = ?'); args.push(status); }
  return db.prepare(`SELECT * FROM li_targets WHERE ${where.join(' AND ')} ORDER BY CASE status WHEN 'ready' THEN 0 WHEN 'new' THEN 1 WHEN 'queued' THEN 2 WHEN 'posting' THEN 2 WHEN 'error' THEN 3 ELSE 4 END, score DESC LIMIT 200`).all(...args);
}

function postedToday() {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  return db.prepare("SELECT COUNT(*) n FROM li_targets WHERE status IN ('posted','posting') AND (posted_at > ? OR queued_at > ?)").get(start.toISOString(), start.toISOString()).n;
}

export function stats() {
  const { rules } = config();
  const c = Object.fromEntries(db.prepare("SELECT status, COUNT(*) n FROM li_targets WHERE found_at > ? GROUP BY status").all(new Date(Date.now() - 3 * 86400000).toISOString()).map((r) => [r.status, r.n]));
  return { ...c, todo: (c.new || 0) + (c.ready || 0), posted_today: postedToday(), daily_limit: rules.daily_limit };
}

export function update(id, { draft }) {
  if (!getTarget(id)) throw new HttpError(404, 'Post non trovato');
  db.prepare("UPDATE li_targets SET draft=?, updated_at=? WHERE id=?").run(String(draft || ''), nowIso(), id);
  return getTarget(id);
}

export function setStatus(id, status) {
  const t = getTarget(id);
  if (!t) throw new HttpError(404, 'Post non trovato');
  if (status === 'queued') {
    if (!String(t.draft || '').trim()) throw new HttpError(400, 'Il commento è vuoto');
    const { rules } = config();
    const queuedToday = postedToday() + db.prepare("SELECT COUNT(*) n FROM li_targets WHERE status='queued'").get().n;
    if (queuedToday >= rules.daily_limit) throw new HttpError(429, `Limite di sicurezza: massimo ${rules.daily_limit} commenti al giorno.`);
    db.prepare("UPDATE li_targets SET status='queued', queued_at=?, error=NULL, updated_at=? WHERE id=?").run(nowIso(), nowIso(), id);
  } else {
    if (!['skipped', 'ready'].includes(status)) throw new HttpError(400, 'Stato non valido');
    db.prepare('UPDATE li_targets SET status=?, updated_at=? WHERE id=?').run(status, nowIso(), id);
  }
  return getTarget(id);
}

/** L'estensione chiede il prossimo commento da pubblicare: rispetta orario, limite giornaliero e pausa casuale. */
export function nextInQueue() {
  const { rules } = config();
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  if (hour < rules.hour_from || hour >= rules.hour_to) return { wait: 'fuori orario', retry_s: 600 };
  if (postedToday() >= rules.daily_limit) return { wait: 'limite giornaliero raggiunto', retry_s: 1800 };
  // pubblicazioni rimaste "in corso" da più di 10 minuti → di nuovo in coda
  db.prepare("UPDATE li_targets SET status='queued' WHERE status='posting' AND updated_at < ?").run(new Date(Date.now() - 10 * 60000).toISOString());
  const last = db.prepare("SELECT MAX(posted_at) t FROM li_targets WHERE status='posted'").get().t;
  const gapMin = Number(DB.getSetting('li_next_gap') || rules.min_gap_min);
  if (last && Date.now() - new Date(last).getTime() < gapMin * 60000) {
    return { wait: 'pausa tra un commento e l\'altro', retry_s: Math.ceil((gapMin * 60000 - (Date.now() - new Date(last).getTime())) / 1000) };
  }
  const t = db.prepare("SELECT * FROM li_targets WHERE status='queued' ORDER BY queued_at LIMIT 1").get();
  if (!t) return { wait: 'coda vuota', retry_s: 60 };
  db.prepare("UPDATE li_targets SET status='posting', updated_at=? WHERE id=?").run(nowIso(), t.id);
  return { item: { id: t.id, url: t.url, activity_url: activityUrl(t.author_url), urn: t.urn, comment: t.draft, author: t.author, snippet: String(t.text || '').replace(/\s+/g, ' ').trim().slice(0, 90) } };
}

export function report(id, { ok, error, followers }) {
  const t = getTarget(id);
  if (!t) throw new HttpError(404, 'Post non trovato');
  const { rules } = config();
  if (followers != null) db.prepare('UPDATE li_targets SET followers=? WHERE id=?').run(followers, id);
  if (ok) {
    db.prepare("UPDATE li_targets SET status='posted', posted_at=?, error=NULL, updated_at=? WHERE id=?").run(nowIso(), nowIso(), id);
    const gap = rules.min_gap_min + Math.random() * (rules.max_gap_min - rules.min_gap_min);
    DB.setSetting('li_next_gap', gap.toFixed(1));
    DB.log(null, 'linkedin', 'success', `Commento pubblicato sul post di ${t.author}`);
  } else {
    db.prepare("UPDATE li_targets SET status='error', error=?, updated_at=? WHERE id=?").run(String(error || 'errore sconosciuto').slice(0, 500), nowIso(), id);
    DB.log(null, 'linkedin', 'error', `Commento non pubblicato (${t.author}): ${error}`);
  }
  return getTarget(id);
}
