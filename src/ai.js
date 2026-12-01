// Triage commenti con un modello leggero via OpenRouter (bozze, nascondi spam/insulti, ignora)
import * as DB from './db.js';
import { nowIso } from './util.js';

const { db } = DB;
try { db.exec('ALTER TABLE comments ADD COLUMN ai_done INTEGER DEFAULT 0'); } catch { /* già presente */ }

export const DEFAULT_MODEL = 'openai/gpt-4o-mini';
export const DEFAULT_TONE = `Sono Fabio Fregoni, graphic e web designer con 18 anni di esperienza (Brescia). Rispondo ai commenti in prima persona singolare, mai "noi".
Tono: diretto, caldo, concreto, colloquiale ma professionale. Frasi corte. Do del tu. Niente frasi da AI, niente giri di parole, niente "Grazie per il tuo prezioso commento".
Se è una domanda: rispondo nel merito con un consiglio pratico ed un esempio concreto, in 1-3 frasi.
Se è un complimento con contenuto: ringrazio in modo naturale e aggiungo un piccolo spunto o una domanda per continuare la conversazione.
Massimo 1 emoji, solo se ci sta. Mai link, mai vendere in modo aggressivo; se la persona chiede un parere sul suo sito posso invitarla a scrivermi in privato.`;

const SYSTEM = `Gestisci i commenti ai post social di Fabio Fregoni. Per ogni commento decidi UNA azione:
- "reply": il commento merita una risposta (domanda, opinione, complimento con contenuto, dubbio). Scrivi la bozza nel tono indicato.
- "hide": spam, promozioni (follower, crypto, "guarda il mio profilo", link sospetti), insulti, contenuti offensivi o volgari.
- "ignore": solo emoji, tag di altre persone senza testo, ringraziamenti/complimenti di 1-3 parole ("top", "grande", "👏").
Nel dubbio tra hide e reply/ignore, NON nascondere: le critiche educate meritano una risposta.
Rispondi SOLO con JSON valido: {"action":"reply|hide|ignore","reply":"testo della bozza (solo se reply)","note":"motivo in max 12 parole, in italiano"}`;

export function config() {
  return {
    key: DB.getSetting('openrouter_api_key'),
    model: DB.getSetting('ai_model') || DEFAULT_MODEL,
    enabled: DB.getSetting('ai_enabled', '1') === '1',
    autoHide: DB.getSetting('ai_autohide', '1') === '1',
    tone: DB.getSetting('ai_tone') || DEFAULT_TONE,
  };
}

async function ask(cfg, userMsg) {
  const reasoning = /gpt-5|o\d|reason|thinking|r1/i.test(cfg.model);
  const call = async (jsonMode) => {
    const body = {
      model: cfg.model,
      max_tokens: reasoning ? 4000 : 800,
      messages: [{ role: 'system', content: `${SYSTEM}\n\nTONO DI VOCE DI FABIO:\n${cfg.tone}` }, { role: 'user', content: userMsg }],
    };
    if (!reasoning) body.temperature = 0.4;
    if (reasoning) body.reasoning = { effort: 'minimal', exclude: true };
    if (jsonMode) body.response_format = { type: 'json_object' };
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://social.fabiofregoni.com', 'X-Title': 'FF Social' },
      body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${j.error?.message || 'errore'}`);
    return j.choices?.[0]?.message?.content || '';
  };
  let txt = await call(true);
  let m = txt.match(/\{[\s\S]*\}/);
  if (!m) { txt = await call(false); m = txt.match(/\{[\s\S]*\}/); }
  if (!m) throw new Error(`Risposta AI non valida (${txt ? `"${txt.slice(0, 120)}"` : 'vuota'}). Prova un altro modello, es. openai/gpt-4o-mini`);
  try { return JSON.parse(m[0]); } catch { throw new Error(`JSON AI non leggibile: ${m[0].slice(0, 120)}`); }
}

/** Analizza i commenti nuovi non ancora valutati. hideFn(id) nasconde sul social. */
export async function triage(hideFn, limit = 25) {
  const cfg = config();
  if (!cfg.enabled || !cfg.key) return { skipped: true };
  const rows = db.prepare("SELECT * FROM comments WHERE status='new' AND is_own=0 AND COALESCE(ai_done,0)=0 ORDER BY timestamp LIMIT ?").all(limit);
  const out = { reply: 0, hide: 0, ignore: 0, errors: 0 };
  for (const c of rows) {
    try {
      const p = c.post_id ? DB.getPost(c.post_id) : null;
      const caption = p?.channels?.[c.channel]?.text || '';
      const parent = c.parent_id ? db.prepare('SELECT username, text FROM comments WHERE id=?').get(c.parent_id) : null;
      const msg = [
        `Social: ${c.channel === 'instagram' ? 'Instagram' : 'Threads'}${c.channel === 'threads' ? ' (risposta max 500 caratteri)' : ''}`,
        `Post: "${p?.title || ''}"`,
        `Testo del post: """${caption.slice(0, 1200)}"""`,
        parent ? `È una risposta al commento di @${parent.username}: "${parent.text}"` : '',
        `Commento di @${c.username}: """${c.text}"""`,
      ].filter(Boolean).join('\n');
      const r = await ask(cfg, msg);
      const note = `🤖 ${r.note || ''}`.trim();
      if (r.action === 'hide' && cfg.autoHide) {
        await hideFn(c.id);
        db.prepare('UPDATE comments SET draft_note=?, ai_done=1 WHERE id=?').run(note, c.id);
        out.hide++;
      } else if (r.action === 'ignore') {
        db.prepare("UPDATE comments SET status='ignored', draft_note=?, ai_done=1, updated_at=? WHERE id=?").run(note, nowIso(), c.id);
        out.ignore++;
      } else {
        const reply = String(r.reply || '').slice(0, c.channel === 'threads' ? 500 : 2000);
        db.prepare("UPDATE comments SET status=?, draft=?, draft_note=?, ai_done=1, updated_at=? WHERE id=?")
          .run(reply ? 'draft' : 'new', reply || null, r.action === 'hide' ? `${note} (da nascondere? auto-nascondi disattivato)` : note, nowIso(), c.id);
        out.reply++;
      }
    } catch (e) {
      out.errors++;
      DB.log(c.post_id, c.channel, 'error', `AI commenti: ${e.message}`);
      if (/401|402|403/.test(e.message)) break;
    }
  }
  if (rows.length) DB.log(null, null, 'info', `AI commenti: ${out.reply} bozze, ${out.hide} nascosti, ${out.ignore} ignorati`);
  return out;
}

export async function testKey() {
  const cfg = config();
  if (!cfg.key) throw new Error('Inserisci prima la chiave OpenRouter');
  const r = await ask(cfg, 'Social: Instagram\nPost: "La regola del 60-30-10"\nTesto del post: """Colori giusti, dosi sbagliate? La regola che uso su ogni sito è la 60-30-10: 60% colore dominante (sfondi e grandi aree), 30% secondario (blocchi, card e menu), 10% colore in evidenza solo dove vuoi il clic."""\nCommento di @test: """Ma il 10% vale anche per le grafiche dei post social?"""');
  return r;
}
