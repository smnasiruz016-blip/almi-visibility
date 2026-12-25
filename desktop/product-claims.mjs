/**
 * RR-474 item 9 · THE PRODUCT'S OWN CLAIMS: one small list per product — each line true, with the page it stands on and the day it was read.
 * An article's offers and comparisons use these lines only: "half the price of …" is written when, and only when, a dated line backs it.
 *   · kind "product": what the product does, its price, its free taste (the product's own page).
 *   · kind "compare": what ANOTHER provider's own page says about itself, read on a day. Older than COMPARE_DAYS: not used until read again.
 * The client adds, changes and removes lines in the app (product-claims.json in the product's folder); the seeds below start AlmiWorld's own.
 */
export const COMPARE_DAYS = 62; // the same limit as AlmiOET's own comparison gate
const OET = "https://almioet.almiworld.com/";
/* AlmiOET: its live home page, read 2026-12-19; the comparison: its comparison file (src/content/comparison.ts), each cell read on the provider's own page */
const ALMIOET = Object.freeze([
  ["product", "AlmiOET covers all 12 OET professions.", OET, "AlmiOET", "2026-12-19"],
  ["product", "AlmiOET costs $15/month and you can cancel anytime.", OET, "AlmiOET", "2026-12-26"],
  ["product", "You can try AlmiOET free for 48 hours, with no card.", OET, "AlmiOET", "2026-12-19"],
  ["product", "AlmiOET has 20 full timed mock exams.", OET, "AlmiOET", "2026-12-19"],
  ["product", "AlmiOET has 203 Listening and 193 Reading practice items, each question with an explanation.", OET, "AlmiOET", "2026-12-19"],
  ["product", "AlmiOET has at least 30 Writing letters and 40 Speaking role-plays for your own profession.", OET, "AlmiOET", "2026-12-19"],
  ["product", "AlmiOET gives a model letter with commentary for every Writing task, and AI feedback on your Writing and Speaking when you submit.", OET, "AlmiOET", "2026-12-19"],
  ["product", "AlmiOET's scores are practice estimates, not official OET results.", OET, "AlmiOET", "2026-12-19"],
  ["compare", "Oplo's price is $24.99/month or $149.99/year in the US App Store; AlmiOET is $15/month.", "https://apps.apple.com/us/app/id6772713510", "Oplo, US App Store", "2026-12-18"],
  ["compare", "E2 Language's OET courses start from 75.90 USD (Express).", "https://www.e2language.com/en/oet", "E2 Language", "2026-12-18"],
  ["compare", "Benchmark Education's OET course starts from $79 for 3 months (Essentials).", "https://edubenchmark.com/course/oet", "Benchmark Education", "2026-12-18"],
].map(([kind, text, url, source, readOn]) => Object.freeze({ kind, text, url, source, readOn })));
const SEEDS = Object.freeze({ "almioet.almiworld.com": ALMIOET });
export const CLAIMS_FILE = "product-claims.json";
const clean = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return null; } };
/** one line as the client typed it → { claim } | { refused } */
export function claimFrom(v = {}) {
  const text = clean(v.text), url = clean(v.url), source = clean(v.source) || hostOf(url), readOn = clean(v.readOn), kind = v.kind === "compare" ? "compare" : "product";
  if (text.length < 8 || text.length > 300) return { refused: "Write the claim in one sentence (8–300 characters)." };
  if (!/^https?:\/\/[^/]+\.[^/]+/.test(url)) return { refused: "Give the page the claim stands on: a full web address." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(readOn) || Number.isNaN(Date.parse(readOn)) || readOn > new Date(Date.now() + 864e5).toISOString().slice(0, 10)) return { refused: "Give the day you read it, as 2026-12-19." };
  return { claim: { kind, text, url, source, readOn } };
}
/** the product's lines: the client's own list once saved, else the seed, else its own description from Setup. → [{ kind, text, url, source, readOn, old? }] */
export function claimsOfProduct({ saved = null, site = null, what = null, name = null, today }) {
  const list = Array.isArray(saved?.claims) ? saved.claims : SEEDS[hostOf(site)] ?? (clean(what) && site ? [{ kind: "product", text: clean(what).slice(0, 300), url: site, source: name ?? hostOf(site), readOn: today }] : []);
  return list.map((c) => ({ ...c, old: c.kind === "compare" && (Date.parse(today) - Date.parse(c.readOn)) / 864e5 > COMPARE_DAYS }));
}
/** the lines an article may use, numbered P1, P2, … (a comparison read too long ago is left out) */
export const usableClaims = (o) => claimsOfProduct(o).filter((c) => !c.old).map((c, i) => ({ id: `P${i + 1}`, ...c, quote: c.text }));
