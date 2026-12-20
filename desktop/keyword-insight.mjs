/**
 * RR-492 KW-02 + KW-03 · WHAT A SEARCH IS FOR, AND HOW HARD IT LOOKS. Both are worked out by rules, from the words and from what the keyword
 * database already holds; nothing is bought and no AI is asked. They are estimates and every screen says so.
 */
export const INTENTS = Object.freeze({ transactional: "wants to buy or sign up", commercial: "is comparing before buying", informational: "wants to know something", navigational: "is looking for one site" });
const has = (t, re) => re.test(t);
const BUY = /\b(buy|purchase|order|book|booking|hire|rent|coupon|promo code|discount|deals?|for sale|cheap(?:est)?|near me|subscribe|subscription|sign ?up|register|registration|enrol|enroll|apply|download|free trial|kaufen|bestellen|acheter|comprar|comprare|bestellen|kopen)\b/i;
const COMPARE = /\b(best|top|vs|versus|compar(?:e|ison)|reviews?|alternatives?|price|prices|pricing|cost|costs|fees?|which is better|recommended|ranking|meilleur|mejor|migliore|beste|preis|prix|precio)\b/i;
const KNOW = /^(what|how|why|when|where|who|which|can|is|are|do|does|should|was|were|will)\b|\b(meaning|definition|guide|tutorial|tips|examples?|template|syllabus|format|explained|requirements?|eligibility|difference|list of|pdf|sample|practice|preparation|learn|ideas)\b|\?$/i;
const SITE = /\b(login|log in|signin|sign in|portal|official (?:site|website)|website|customer service|contact number|my account)\b|\.(com|org|net|co|io)\b/i;
/** one label per search. The order decides: a question is a question first, "buy X" is buying, a brand's own name alone is navigation. */
export function intentOf(text, { brands = [] } = {}) {
  const t = String(text ?? "").toLowerCase().replace(/\s+/g, " ").trim();
  if (has(t, SITE) || brands.some((b) => b && t === String(b).toLowerCase().trim())) return "navigational";
  if (/^(what|how|why|when|where|who|which|can|is|are|do|does|should)\b/.test(t) && !/^(where (can i|to|do i) (buy|order|book)|how much)\b/.test(t)) return /\b(best|better|vs|versus)\b/.test(t) ? "commercial" : "informational";
  if (/^how much\b/.test(t)) return "commercial";
  if (/^where (can i|to|do i) (buy|order|book)\b/.test(t) || has(t, BUY)) return "transactional";
  if (has(t, COMPARE)) return "commercial";
  if (has(t, KNOW)) return "informational";
  return "informational";
}

export const DIFFICULTY_HELP = "Difficulty, 0 (easy) to 100 (hard), is AlmiVisibility's own estimate, not a measurement. It adds three things: how many people search it each month (more searches, more sites want it: up to 45), how short it is (one or two words are contested by big sites: up to 35), and what the search is for (people ready to buy or comparing: up to 20). When Google Ads says how many advertisers want the word, that replaces half of the last two. It does not look at the links of the pages that rank today, so check the first results yourself before you decide.";
/** → 0…100, or null when there is nothing to judge (no monthly figure) */
export function difficultyOf({ text, monthly = null, competition = null, intent = intentOf(text) }) {
  if (monthly === null || monthly === undefined || !Number.isFinite(Number(monthly))) return null;
  const n = String(text).trim().split(/\s+/).length, volume = Math.min(45, Math.max(0, (Math.log10(Math.max(1, Number(monthly))) / 6) * 45));
  const length = n <= 1 ? 35 : n === 2 ? 27 : n === 3 ? 18 : n === 4 ? 10 : 4, kind = { transactional: 20, commercial: 17, navigational: 14, informational: 8 }[intent];
  const ads = typeof competition === "number" ? (competition > 1 ? competition / 100 : competition) : ({ LOW: 0.2, MEDIUM: 0.5, HIGH: 0.9 }[String(competition ?? "").toUpperCase()] ?? null);
  const rest = ads === null ? length + kind : (length + kind) / 2 + ads * 27.5;
  return Math.max(0, Math.min(100, Math.round(volume + rest)));
}
export const isQuestion = (t) => /\?$|^(what|how|why|when|where|who|which|can|is|are|do|does|should)\b/i.test(String(t).trim());

/** one cell of a CSV file: quoted when needed, and never a formula when a spreadsheet opens it */
export const csvCell = (v) => { let s = v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : String(v); if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+([.,]\d+)?%?$/.test(s)) s = `'${s}`; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const csvOf = (cols, rows) => `\ufeff${[cols, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;

/** every keyword of the database as rows, filtered: { q, intent, questions, location } */
export function keywordRows(db, { currentOf, brands = [], filter = {} }) {
  const out = [];
  for (const k of Object.values(db?.keywords ?? {})) {
    const all = Object.values(k.now), o = filter.location ? currentOf({ now: Object.fromEntries(all.filter((x) => x.location === filter.location).map((x, i) => [i, x])) }) : currentOf(k); if (!o) continue;
    const intent = intentOf(k.text, { brands }), q = isQuestion(k.text);
    if (filter.intent && filter.intent !== intent) continue; if (filter.questions && !q) continue; if (filter.q && !k.text.toLowerCase().includes(String(filter.q).toLowerCase())) continue;
    out.push({ text: k.text, range: o.label ?? null, monthly: o.said ?? null, intent, question: q, difficulty: difficultyOf({ text: k.text, monthly: o.said, competition: o.competition, intent }), location: o.location, period: o.period, source: o.source, on: o.on });
  }
  return out.sort((a, b) => (b.monthly ?? -1) - (a.monthly ?? -1) || a.text.localeCompare(b.text));
}
