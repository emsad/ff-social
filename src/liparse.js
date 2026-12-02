// Riconosce i numeri copiati dalla pagina "Analisi dei post" di LinkedIn (italiano e inglese)
const FIELDS = [
  ['impressions', /^(impressioni|impressions)$/i],
  ['reached', /^(utenti raggiunti|members reached)$/i],
  ['profile_views', /^(visitatori del profilo da questo post|visualizzazioni del profilo da questo post|profile viewers from this post)$/i],
  ['followers_gained', /^(follower acquisiti da questo post|followers gained from this post)$/i],
  ['social_interactions', /^(interazioni social|social engagements)$/i],
  ['reactions', /^(reazioni|reactions)$/i],
  ['comments', /^(commenti|comments)$/i],
  ['reposts', /^(diffusioni del post|diffusioni|reposts)$/i],
  ['saves', /^(salvataggi|saves)$/i],
  ['sends', /^(invii su linkedin|invii|sends on linkedin|sends)$/i],
];
const num = (s) => {
  const t = String(s).trim().replace(/[\s.](?=\d{3}\b)/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Math.round(Number(t));
};

export function parseLinkedinAnalytics(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/^\s*[*•-]\s*/, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim()).filter(Boolean);
  const out = {};
  for (let i = 0; i < lines.length; i++) {
    for (const [key, re] of FIELDS) {
      if (key in out || !re.test(lines[i])) continue;
      // numero subito prima (es. "44" / "Impressioni") o subito dopo (es. "Reazioni" / "2")
      const before = i > 0 ? num(lines[i - 1]) : null;
      const after = i + 1 < lines.length ? num(lines[i + 1]) : null;
      const v = key === 'reactions' || key === 'comments' || key === 'reposts' || key === 'saves' || key === 'sends'
        ? (after ?? before) : (before ?? after);
      if (v != null) out[key] = v;
    }
    const pct = lines[i + 1] && lines[i + 1].match(/^(\d+(?:[.,]\d+)?)\s*%$/);
    if (pct && /nella rete|in your network/i.test(lines[i])) out.in_network_pct = Number(pct[1].replace(',', '.'));
    if (pct && /al di fuori della tua rete|outside your network/i.test(lines[i])) out.out_network_pct = Number(pct[1].replace(',', '.'));
  }
  const urn = String(text).match(/urn:li:(activity|ugcPost|share):\d+/);
  return { metrics: out, urn: urn ? urn[0] : null, found: Object.keys(out).length };
}

/** Trova il post a cui si riferiscono le statistiche confrontando il testo incollato con i testi LinkedIn dei post. */
export function matchPost(text, posts) {
  const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const T = norm(String(text).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'));
  let best = null;
  for (const p of posts) {
    const li = p.channels?.linkedin;
    if (!li?.enabled || !li.text) continue;
    const firstLines = li.text.split('\n').map((l) => l.trim()).filter((l) => l.length > 12).slice(0, 4);
    const hits = firstLines.filter((l) => T.includes(norm(l))).length;
    if (hits && (!best || hits > best.hits)) best = { post: p, hits };
  }
  return best?.post || null;
}
