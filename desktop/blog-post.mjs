/**
 * 🔴 RR-474 items 1–4, 7, 8, 12 · THE ARTICLE: its own output, separate from the SEO question pages (owner's frozen standard:
 * VISIBILITY_BLOG_AUDIT_AND_RESEARCH_2026-12.md, PART C).
 *   · SIX FORMATS — mistakes, vs, story, myth, verdict, howto — picked from what the reader asked (formatOf).
 *   · TITLE — several candidates from different formulas, each judged by code (titleFaults), the best one kept (pickTitle). The raw search
 *     question is never the title: it is the subheading over the direct answer, and the first question of the FAQ.
 *   · SHAPE — three hook lines, a 40–60-word direct answer with its source, the format's sections, at most three offers, FAQ, sources.
 *   · FACTS — a fact is cited inline as [the words](F3): the link is the words themselves. The claim-to-source record stays on the link
 *     (data-claim-id) and in the list of sources at the end; no "(Source: …, checked …)" stands inside a sentence or a post.
 *   · THE GATE (articleFaults) — every number has a source link, no guarantee, the hook, the answer's length, the title's length, the promise
 *     kept, the FAQ, the offers against the product's own claims, the posts. Pure code; the judge (desktop/blog-writer.mjs) comes after it.
 * Pure: nothing is fetched, written or published here. Generic: it names no client.
 */
import { guaranteeIn } from "../src/page/guarantee.mjs";
import { renderJoined } from "../src/page/joined-page.mjs";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const straight = (s) => String(s ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const wordsOf = (s) => clean(s).split(" ").filter((w) => /[\p{L}\p{N}]/u.test(w));
const tokens = (s) => straight(s).toLowerCase().match(/[a-z0-9+]+/g) ?? [];
const SMALL = new Set("a an the of and or to in on at by for from with as is are was were be been it its do does did i my me you your we our how what which who when where why can should will would there that this than then vs versus better best take test exam".split(" "));
const keyTokens = (s) => [...new Set(tokens(s).filter((w) => !SMALL.has(w)))];

export const FORMATS = Object.freeze(["mistakes", "vs", "story", "myth", "verdict", "howto"]);
export const TONES = Object.freeze([
  Object.freeze({ id: "calm", name: "Calm", rule: "Neutral and plain. State what is true and what to do. No commands in the title." }),
  Object.freeze({ id: "confident", name: "Confident", rule: "Verdicts, and \"you\". Say which is better for this reader, and why." }),
  Object.freeze({ id: "bold", name: "Bold", rule: "Commands (\"Stop…\"), loss words (sink, cost, stop), direct verdicts, sharp contrasts." }),
  Object.freeze({ id: "fearless", name: "Fearless", rule: "Provocation and rhetorical challenge, one-line paragraphs. \"One asks you about zoos. The other asks you about your own job. Choose.\"" }),
]);
export const TONE_DEFAULT = "bold"; // owner, 19 Dec 2026
export const toneOf = (id) => TONES.find((t) => t.id === id) ?? TONES.find((t) => t.id === TONE_DEFAULT);

/** The format a question asks for. `hasStory`: real, quoted experience of a person stands in the sources. */
export function formatOf(question, { hasStory = false } = {}) {
  const q = straight(question).toLowerCase();
  if (/\bvs\b|\bversus\b|\bbetter than\b|\bor\b.*\b(better|easier|harder|choose|take)\b|\b(better|easier|harder)\b.*\bor\b|\bdifference between\b|\bcompared (to|with)\b/.test(q)) return "vs";
  if (/\bmistakes?\b|\bfail(s|ed|ing|ure)?\b|\berrors?\b|\bwrong\b|\blos(e|ing) marks\b/.test(q)) return "mistakes";
  if (hasStory) return "story";
  if (/\bmyths?\b|\bis it true\b|\btrue that\b|\breally\b/.test(q)) return "myth";
  if (/\bworth\b|\bis (it|.{2,40}) (hard|difficult|easy|enough|good|valid|accepted)\b|^should\b|^is\b|^are\b/.test(q)) return "verdict";
  return "howto";
}

/* ── titles (C2) ── */
export const FORMULAS = Object.freeze({
  stop: Object.freeze({ re: /^stop\b/i, shape: "Stop [Losing/Failing/Wasting] [X]: N [Mistakes] [Audience] Make" }),
  sink: Object.freeze({ re: /\b(mistakes?|habits?|errors?|reasons?|rules?)\b.*\b(sink|cost|kill|ruin|fail|lose|hold|keep|break)/i, shape: "N [X] Mistakes That Sink Good [Audience] (Fix Them Now)" }),
  vs: Object.freeze({ re: /\bvs\.?\s/i, shape: "[A] vs [B] for [Audience]: The Honest Verdict" }),
  reveal: Object.freeze({ re: /^what\b.*\b(actually|really)\b/i, shape: "What [Body] Actually Asks For [X] — and What It Doesn't" }),
  finally: Object.freeze({ re: /^finally\b/i, shape: "Finally: [Thing] That [Concrete benefit] for [Audience]" }),
  quote: Object.freeze({ re: /^["'“‘]/, shape: "'[Real quote]': Why [Person-type] Switched to [X]" }),
  myth: Object.freeze({ re: /\?\s*no\b|\bmyths?\b/i, shape: "[Common belief]? No. Here's What [Official source] Says" }),
  dead: Object.freeze({ re: /^(is|are|does|do|can|should|will)\b[^?]*\?\s*\S/i, shape: "Is [X] Still [Y] in [this year]? The Straight Answer" }),
  only: Object.freeze({ re: /^the only\b/i, shape: "The Only [Thing] That [Feature] — allowed ONLY when a product claim of the kind \"compare\" proves it" }),
  guide: Object.freeze({ re: /\bcomplete\b.*\bguide\b/i, shape: "[X]: The Complete [this year] Guide for [Audience]" }),
});
const BEST_FOR = Object.freeze({ mistakes: ["stop", "sink"], vs: ["vs", "dead"], story: ["quote", "stop"], myth: ["myth", "reveal"], verdict: ["dead", "reveal"], howto: ["reveal", "finally", "guide", "stop"] });
export const TITLE = Object.freeze({ min: 40, max: 60, h1Max: 110 });
const WORN = /\b(guaranteed|100%|for sure|secrets?|tricks?|hacks?|amazing|shocking|unbelievable|you won't believe|mind-?blowing)\b/i;
const formulaOf = (title) => Object.entries(FORMULAS).find(([, f]) => f.re.test(straight(title)))?.[0] ?? null;
/** what is wrong with one title (an empty list = it may stand) */
export function titleFaults(title, { keyword = "", question = "", compareProved = false } = {}) {
  const t = clean(straight(title)), f = [];
  if (t.length < TITLE.min || t.length > TITLE.max) f.push(`the title has ${t.length} characters (${TITLE.min}–${TITLE.max})`);
  if (WORN.test(t)) f.push(`a worn-out or banned title word: "${WORN.exec(t)[0]}"`);
  if (guaranteeIn(t)) f.push("the title guarantees a result");
  const k = formulaOf(t); if (!k) f.push("the title follows none of the title formulas");
  if (k === "only" && !compareProved) f.push("\"The only…\" without a dated comparison that proves it");
  const bare = (s) => tokens(s).join(" "); if (question && bare(t) === bare(question)) f.push("the title is the raw search question");
  const want = keyTokens(keyword || question).slice(0, 3), half = keyTokens(t.slice(0, Math.ceil(t.length * 0.6))); if (want.length && !want.some((w) => half.includes(w) || half.some((h) => h.startsWith(w) || w.startsWith(h) && h.length > 3))) f.push("the main search words are not in the first half of the title");
  return f;
}
/** the best of the candidates: fewest faults, then the format's own formula, then a length near 55 */
export function pickTitle(candidates, opts = {}) {
  const rows = (candidates ?? []).filter((c) => clean(c?.title)).map((c) => ({ ...c, title: clean(c.title), h1: clean(c.h1 || c.title), formula: formulaOf(c.title), faults: titleFaults(c.title, opts) }));
  const score = (r) => -10 * r.faults.length + ((BEST_FOR[opts.format] ?? []).includes(r.formula) ? 3 : 0) + (/\b(stop|sink|cost|lose|losing|fail|instead|not)\b/i.test(r.title) ? 1 : 0) - Math.abs(r.title.length - 55) / 20;
  rows.sort((a, b) => score(b) - score(a));
  return rows.length ? { chosen: rows[0], rows } : { chosen: null, rows };
}

/* ── the words of an article, and what they cite ── */
const CITE = /\[([^\]\n]+)\]\(((?:F|P)\d+)\)/g;
export const citesIn = (t) => [...String(t ?? "").matchAll(CITE)].map((m) => m[2]);
export const plainOf = (t) => clean(String(t ?? "").replace(CITE, "$1").replace(/\*\*/g, ""));
export const numbersIn = (t) => [...new Set((String(t ?? "").replace(/(\d),(?=\d{3}\b)/g, "$1").match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n))))];
const sentencesOf = (t) => plainOf(t).replace(/\b(e\.g|i\.e|vs|Mr|Mrs|Ms|Dr|approx|min|No)\./g, "$1").split(/(?<=[.!?:])["')]*\s+(?=["'(]?[A-Z0-9])/).filter((s) => wordsOf(s).length);
const BLOCKS = Object.freeze(["p", "why", "fix", "list", "numbers", "before", "after", "quote"]);
/** every unit of text of the article, with where it stands. `example`: made-up letters and lines that show a fix; they state no fact. */
export function unitsOf(a) {
  const u = [], add = (where, path, text, o = {}) => { if (clean(text)) u.push({ where, path, text: String(text), ...o }); };
  add("title", "title", a.title, { head: true }); add("h1", "h1", a.h1, { head: true }); add("description", "description", a.description, { head: true });
  (a.hook ?? []).forEach((l, i) => add(`hook line ${i + 1}`, `hook.${i}`, l, { hook: true }));
  add("the direct answer", "answer", a.answer); add("the first offer", "softCta", a.softCta, { cta: true }); add("the verdict", "verdict", a.verdict);
  (a.table?.rows ?? []).forEach((r, j) => (r.cells ?? []).forEach((c, i) => add(`the table, "${clean(r.label)}", column ${i + 1}`, `table.rows.${j}.cells.${i}`, c)));
  (a.sections ?? []).forEach((s, i) => { add(`heading ${i + 1}`, `sections.${i}.h2`, s.h2, { head: true }); (s.blocks ?? []).forEach((b, j) => { const example = b.type === "before" || b.type === "after", at = `sections.${i}.blocks.${j}`; add(`section ${i + 1}, part ${j + 1} (${b.type})`, `${at}.text`, b.text, { example, block: b.type }); (b.items ?? []).forEach((x, k) => add(`section ${i + 1}, part ${j + 1}, line ${k + 1}`, `${at}.items.${k}`, x, { item: true })); }); });
  add("the main offer", "mainCta", a.mainCta, { cta: true }); add("the last offer", "finalCta", a.finalCta, { cta: true });
  (a.faq ?? []).forEach((q, i) => { add(`FAQ question ${i + 1}`, `faq.${i}.question`, q.question, { head: true }); add(`FAQ answer ${i + 1}`, `faq.${i}.answer`, q.answer, { faq: true }); });
  return u;
}
const SOCIAL_PATHS = Object.freeze({ "the LinkedIn post": ["social.linkedin"], "the Facebook post": ["social.facebook"], "the Pinterest pin": ["social.pinterest.title", "social.pinterest.description", "social.pinterest.board", "social.pinterest.alt"] });
/** the places a fault can be put right by new words alone ([] = the article's shape is wrong, not its words) */
export const pathsOf = (a, where) => SOCIAL_PATHS[where] ?? unitsOf(a).filter((u) => u.where === where).map((u) => u.path);
export const textAt = (a, path) => path.split(".").reduce((o, k) => o?.[k], a);
/** the article with new words at one place; a place that does not exist changes nothing */
export function withText(a, path, text) { if (typeof textAt(a, path) !== "string") return a; const b = structuredClone(a), keys = path.split("."), last = keys.pop(); keys.reduce((o, k) => o[k], b)[last] = String(text); return b; }
export const COUNTED_LABEL = Object.freeze({ mistakes: "Mistake", myth: "Myth", story: "Lesson", howto: "Step" });
const countedOf = (a) => (a.sections ?? []).filter((s) => s.counted === true);

const HOOK_MARK = /\byou('re|'ll|r)?\b|\bstop\b|\bstart\b|\bdon't\b|\bnot\b|\bbut\b|\binstead\b|\blos(e|es|ing|t)\b|\bfail|\bcosts?\b|\bsinks?\b|\bnever\b|\bwrong\b|["?]/i;
const GENERIC_H2 = /^(introduction|intro|conclusion|overview|summary|background|pros|cons|pros and cons|what to know|final thoughts|key takeaways|benefits|about .{0,30})$/i;
const BOILERPLATE = /\bquestions? answered below\b|^(in this (article|post|guide|blog)|welcome to|in today's|are you looking for|when it comes to)\b/i;
const MARKETESE = /\b(revolutionary|amazing|unbelievable|incredible|game-?chang\w*|cutting-edge|world-class|best-in-class|seamless\w*|supercharge\w*|unlock\w*|elevate|transformative|unparalleled|ultimate)\b/gi;
const VAGUE_PROOF = /\b(studies|research|experts?|science|statistics)\s+(shows?|agrees?|says?|proves?|confirms?|suggests?)\b/i;
const FAKE_URGENCY = /\b(last chance|offer ends|hurry|today only|prices? (?:rise|go up) (?:soon|tomorrow|tonight)|only \d+ (?:places|spots|seats) left)\b/i;
const BAIT = /\b(comment|type|reply) ["']?(yes|me|below)\b|\btag (a|your) (friend|colleague)|\blike if\b|\bshare if\b/i;
const IN_TEXT_SOURCE = /\(\s*source\s*:|\bchecked (?:on )?\d{4}-\d{2}-\d{2}/i;
const SUPERLATIVE = /\bthe only\b|\bthe best\b|\bbetter than\b|\bmore than (?:any|every|other)\b|\bcheaper\b|\bhalf the (?:price|cost)\b|\bless than half\b|\bmore .{0,30}\bthan\b/i;
const squash = (t) => tokens(t).join(" ");
const quotesInText = (t) => [...straight(plainOf(t)).matchAll(/"([^"]*)"/g)].map((m) => m[1]).filter((q) => q.length >= 12 && wordsOf(q).length >= 5); // every pair is closed first: the words BETWEEN two short quotations are no quotation

/**
 * 🔴 THE ARTICLE GATE. `facts`: [{ id, text, quote, url, source, readOn, kind }] (F… from pages read, P… the product's own claims);
 * `asked`: the recorded questions [{ id, question }]; `product`: its name. → [{ id, why, where? }]; an empty list = the article may stand.
 */
export function articleFaults(a, { facts = [], asked = [], product = "", year = new Date().getUTCFullYear() } = {}) {
  const f = [], bad = (id, why, where = null) => f.push({ id, why, ...(where ? { where } : {}) });
  const by = new Map(facts.map((x) => [x.id, x])), units = unitsOf(a), n = countedOf(a).length;
  if (!FORMATS.includes(a.format)) bad("FORMAT", "the article has no format");
  const compare = facts.some((x) => x.kind === "compare" && units.some((u) => citesIn(u.text).includes(x.id)));
  for (const w of titleFaults(a.title, { keyword: a.keyword, question: a.question, compareProved: compare })) bad("TITLE", w, "title");
  if (!clean(a.h1) || clean(a.h1).length > TITLE.h1Max) bad("TITLE", `the headline has ${clean(a.h1).length} characters (at most ${TITLE.h1Max})`, "h1");
  if (clean(a.description).length < 70 || clean(a.description).length > 160) bad("TITLE", `the description has ${clean(a.description).length} characters (70–160)`, "description");
  /* the hook */
  const hook = (a.hook ?? []).map(clean).filter(Boolean);
  if (hook.length !== 3) bad("HOOK", `the article opens with ${hook.length} hook lines (it needs 3)`, "hook line 1");
  if (hook[0]) { if (wordsOf(hook[0]).length > 20) bad("HOOK", `the first line has ${wordsOf(hook[0]).length} words (at most 20)`, "hook line 1"); if (!HOOK_MARK.test(straight(hook[0]))) bad("HOOK", "the first line names no pain, verdict, contrast, quote or command", "hook line 1"); }
  if (hook.length && !/\byou/i.test(hook.slice(0, 2).join(" ")) && !keyTokens(a.audience).some((w) => tokens(hook.slice(0, 2).join(" ")).some((x) => x.startsWith(w.replace(/s$/, ""))))) bad("HOOK", "the reader (\"you\") is not in the first two lines", "hook line 1");
  if (BOILERPLATE.test(hook[0] ?? "") || units.some((u) => /\bquestions? answered below\b/i.test(u.text))) bad("OPENER", "a boilerplate opening", "hook line 1");
  /* the direct answer */
  const aw = wordsOf(plainOf(a.answer)).length;
  if (aw < 40 || aw > 60) bad("ANSWER", `the direct answer has ${aw} words (40–60)`, "the direct answer");
  if (!citesIn(a.answer).some((c) => c.startsWith("F"))) bad("ANSWER", "the direct answer has no source link", "the direct answer");
  if (hook.reduce((t, l) => t + wordsOf(l).length, 0) > 110) bad("ANSWER", "the direct answer starts too far down (the three lines have more than 110 words)", "hook line 1");
  /* each number has a source link; each citation exists; quotations are the source's own words */
  const used = new Set(units.flatMap((u) => citesIn(u.text))), anyNumber = new Set([...used].flatMap((id) => { const x = by.get(id); return x ? numbersIn(`${x.text} ${x.quote ?? ""}`) : []; }));
  const free = new Set([String(year), ...(n ? [String(n)] : []), ...countedOf(a).map((_, i) => String(i + 1))]);
  for (const u of units) {
    const ids = citesIn(u.text), p = plainOf(u.text);
    for (const id of ids) if (!by.has(id)) bad("SOURCE", `it cites ${id}, which is not on the fact sheet`, u.where);
    if (/\]\((?!(?:F|P)\d+\))/.test(u.text)) bad("SOURCE", "a link that is not on the fact sheet", u.where);
    if (u.example) continue;
    const mine = new Set(ids.flatMap((id) => { const x = by.get(id); return x ? numbersIn(`${x.text} ${x.quote ?? ""}`) : []; })), loose = u.head || u.hook;
    for (const num of numbersIn(p.replace(/\b\d+-(second|minute)(?= [\w-]*\s?check)/gi, "").replace(/(^|\s)\d+\)\s/g, " "))) if (!free.has(num) && !mine.has(num) && !(loose && anyNumber.has(num))) bad("NUMBER", `the number ${num} has no source link`, u.where);
    if (!loose || ids.length) for (const q of quotesInText(u.text)) { const sources = ids.map((id) => by.get(id)).filter(Boolean); if (sources.length && !sources.some((x) => squash(`${x.quote} ${x.text}`).includes(squash(q)))) bad("QUOTE", `quoted words that are not in the cited source: "${q.slice(0, 80)}"`, u.where); }
    if (u.block === "quote" && !ids.length) bad("QUOTE", "a quotation without its source link", u.where);
  }
  /* what would be a lie */
  for (const u of units) {
    const p = plainOf(u.text), g = guaranteeIn(p);
    if (g) bad("GUARANTEE", `it guarantees a result: "${g}"`, u.where);
    if (VAGUE_PROOF.test(p) && !citesIn(u.text).length) bad("VAGUE", "\"studies show\" or \"experts say\" with none named", u.where);
    if (FAKE_URGENCY.test(p)) bad("URGENCY", "a made-up urgency", u.where);
    if (IN_TEXT_SOURCE.test(p)) bad("SOURCE_TEXT", "a source written inside the sentence (the link carries it)", u.where);
    if (product && !u.example) for (const s of u.text.split(/(?<=[.!?])\s+/)) if (s.toLowerCase().includes(product.toLowerCase()) && SUPERLATIVE.test(plainOf(s)) && !citesIn(s).some((id) => by.get(id)?.kind === "compare")) bad("COMPARE", `a comparison of ${product} with no dated comparison source`, u.where);
  }
  /* the body */
  const secs = a.sections ?? []; if (secs.length < 3) bad("BODY", `${secs.length} sections (at least 3)`);
  for (const [i, s] of secs.entries()) { if (GENERIC_H2.test(clean(s.h2))) bad("HEADING", `a heading that says nothing: "${clean(s.h2)}"`, `heading ${i + 1}`); if (!(s.blocks ?? []).length || (s.blocks ?? []).some((b) => !BLOCKS.includes(b.type))) bad("BODY", "an empty or unknown block", `heading ${i + 1}`); }
  const all = secs.flatMap((s) => s.blocks ?? []);
  if (!all.some((b) => b.type === "before" || b.type === "after")) bad("EXAMPLE", "no example (a before and after)");
  if (!all.some((b) => b.type === "quote") && !units.some((u) => !u.example && citesIn(u.text).length && quotesInText(u.text).length)) bad("QUOTE", "no quotation from a named source");
  for (const t of [a.title, a.h1]) { const m = /\b(\d+)\b(?!\s*(?:%|words?|minutes?|days?))/.exec(clean(t).replace(new RegExp(`\\b${year}\\b`, "g"), "")); if (m && /\b(mistakes?|habits?|errors?|reasons?|myths?|lessons?|steps?|rules?|ways?)\b/i.test(t) && Number(m[1]) !== n) bad("PROMISE_KEPT", `the title promises ${m[1]}, the article has ${n}`, "title"); }
  if (a.format === "mistakes" && n < 3) bad("PROMISE_KEPT", `a mistakes article with ${n} mistakes`);
  if (a.format === "vs") { if (!clean(a.verdict)) bad("PROMISE_KEPT", "a comparison with no verdict"); if ((a.table?.rows ?? []).length < 3 || (a.table?.columns ?? []).length < 2) bad("PROMISE_KEPT", "a comparison with no table of facts"); for (const r of a.table?.rows ?? []) if (!(r.cells ?? []).some((c) => citesIn(c).length)) bad("SOURCE", `the table row "${clean(r.label)}" has no source link`); }
  /* the offers */
  const ctas = [a.softCta, a.mainCta, a.finalCta].filter(clean); if (!ctas.length || !clean(a.mainCta)) bad("OFFER", "no offer"); else if (!citesIn(a.mainCta).some((id) => id.startsWith("P"))) bad("OFFER", "the main offer states none of the product's own claims", "the main offer");
  /* reading */
  const prose = units.filter((u) => !u.head && !u.example && !u.item).flatMap((u) => sentencesOf(u.text)), avg = prose.length ? prose.reduce((t, s) => t + wordsOf(s).length, 0) / prose.length : 0;
  if (avg > 20) bad("READING", `the average sentence has ${avg.toFixed(1)} words (at most 20)`);
  for (const u of units) if (!u.example && wordsOf(plainOf(u.text)).length > 95) bad("READING", `a paragraph of ${wordsOf(plainOf(u.text)).length} words (at most 95)`, u.where);
  if (!a.table && !all.some((b) => (b.items ?? []).length)) bad("READING", "no list and no table");
  const loud = units.flatMap((u) => plainOf(u.text).match(MARKETESE) ?? []); if (loud.length > 1) bad("MARKETESE", `empty praise words: ${[...new Set(loud)].join(", ")}`);
  /* the FAQ: recorded questions, each answered with its link; the searched question is one of them */
  const faq = a.faq ?? [], known = new Map(asked.map((q) => [q.id, q.question]));
  if (faq.length < 3 || faq.length > 5) bad("FAQ", `${faq.length} questions in the FAQ (3–5)`);
  for (const [i, q] of faq.entries()) { if (!citesIn(q.answer).length) bad("FAQ", "an answer with no source link", `FAQ answer ${i + 1}`); if (asked.length >= 3) { const was = known.get(q.askedId), k = keyTokens(was); if (!was) bad("FAQ", "a question nobody was recorded asking", `FAQ question ${i + 1}`); else { const now = new Set(tokens(q.question)); if (k.length && k.filter((w) => now.has(w)).length / k.length < 0.5) bad("FAQ", `not the recorded question ("${clean(was)}")`, `FAQ question ${i + 1}`); } } }
  if (a.question) { const want = keyTokens(a.question); if (want.length && !faq.some((q) => { const have = new Set(tokens(q.question)); return want.filter((w) => have.has(w)).length / want.length >= 0.6; })) bad("FAQ", "the searched question is not in the FAQ"); }
  for (const x of socialFaults(a, { numbers: new Set([...anyNumber, ...free]) })) f.push(x);
  return f;
}

/* ── the posts (C9): LinkedIn, Facebook, Pinterest ── */
export const SOCIAL = Object.freeze({ linkedinLine: 120, linkedin: 3000, facebook: 2000, pinTitle: 100, pinText: 500 });
const LINK = "[link]";
export function socialFaults(a, { numbers = null } = {}) {
  const f = [], bad = (why, where) => f.push({ id: "SOCIAL", why, where }), s = a.social ?? {}, li = String(s.linkedin ?? ""), fb = String(s.facebook ?? ""), pin = s.pinterest ?? {};
  const first = li.split("\n").find((l) => clean(l)) ?? ""; if (!clean(first) || first.length > SOCIAL.linkedinLine) bad(`the first LinkedIn line has ${first.length} characters (1–${SOCIAL.linkedinLine})`, "the LinkedIn post");
  if (li.length > SOCIAL.linkedin) bad("the LinkedIn post is too long", "the LinkedIn post"); if (!clean(fb) || fb.length > SOCIAL.facebook) bad("the Facebook post is empty or too long", "the Facebook post");
  for (const [where, t] of [["the LinkedIn post", li], ["the Facebook post", fb]]) if (t.split(LINK).length !== 2) bad(`it must carry the article's link once (${LINK})`, where);
  if (!clean(pin.title) || clean(pin.title).length > SOCIAL.pinTitle) bad(`the Pinterest title has ${clean(pin.title).length} characters (1–${SOCIAL.pinTitle})`, "the Pinterest pin");
  if (!clean(pin.description) || clean(pin.description).length > SOCIAL.pinText) bad(`the Pinterest description has ${clean(pin.description).length} characters (1–${SOCIAL.pinText})`, "the Pinterest pin"); if (!clean(pin.board) || !clean(pin.alt)) bad("the pin needs a board and an alt text", "the Pinterest pin");
  for (const [where, t] of [["the LinkedIn post", li], ["the Facebook post", fb], ["the Pinterest pin", `${pin.title ?? ""}. ${pin.description ?? ""} ${pin.alt ?? ""}`]]) {
    if (guaranteeIn(t)) bad(`it guarantees a result: "${guaranteeIn(t)}"`, where); if (BAIT.test(straight(t))) bad("engagement bait", where); if (IN_TEXT_SOURCE.test(t)) bad("a source written in the post (it stands in the article)", where);
    if (numbers) for (const num of numbersIn(t.replace(/#\w+/g, (h) => h.replace(/\d/g, "")))) if (!numbers.has(num) && !(num.length === 1 && new RegExp(`#${num}\\b`).test(t))) bad(`the number ${num} is not in the article's sources`, where);
  }
  return f;
}
/** the posts as the client copies them: [{ network, text, … }], each with the article's own address */
export function articlePosts(a, url) {
  const s = a.social ?? {}, at = (t) => String(t ?? "").split(LINK).join(url).trim(), pin = s.pinterest;
  return [["LinkedIn", s.linkedin], ["Facebook", s.facebook]].filter(([, t]) => clean(t)).map(([network, t]) => ({ network, text: at(t) }))
    .concat(pin?.title ? [{ network: "Pinterest", title: clean(pin.title), description: clean(pin.description), board: clean(pin.board), alt: clean(pin.alt), link: url, text: `${clean(pin.title)}\n\n${clean(pin.description)}\n\nBoard: ${clean(pin.board)}\nAlt text: ${clean(pin.alt)}\nLink: ${url}` }] : []);
}

/* ── the page ── */
const KIND_NOTE = Object.freeze({ teacher: "teachers' view", experience: "a test taker's own words", product: "our own page" });
/* the article's own small layout, inside its content (a WordPress theme or a site layout that takes only the content keeps it); no colour or font of its own */
const ARTICLE_CSS = ".av-article{max-width:760px;margin:0 auto;line-height:1.65;overflow-wrap:break-word}.av-article h1{font-size:clamp(1.7rem,5vw,2.4rem);line-height:1.2;margin:8px 0}.av-article h2{font-size:1.4rem;line-height:1.3;margin:34px 0 10px}.av-article .byline{font-size:.9rem;opacity:.75;margin:0 0 18px}.av-article .hook p{font-size:1.15rem;margin:10px 0}.av-article .hook p:first-child{font-weight:700;font-size:1.25rem}.av-article .answer,.av-article .offer,.av-article .verdict{border:1px solid rgba(127,127,127,.35);border-left-width:5px;border-radius:12px;padding:12px 18px;margin:22px 0}.av-article .answer h2{margin-top:4px}.av-article blockquote{margin:16px 0;padding:4px 18px;border-left:4px solid rgba(127,127,127,.5);font-style:italic}.av-article .example{background:rgba(127,127,127,.1);border-radius:10px;padding:10px 14px}.av-article table{width:100%;border-collapse:collapse;display:block;overflow-x:auto}.av-article th,.av-article td{border:1px solid rgba(127,127,127,.35);padding:8px 10px;text-align:left;vertical-align:top}.av-article .cta{display:inline-block;padding:12px 22px;border-radius:999px;font-weight:700}.av-article .sources{font-size:.9rem}";
/** text with its inline links: [words](F3) → a link on the words, its claim recorded on it */
function rich(text, by) {
  let out = "", last = 0; const t = String(text ?? "");
  const b = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  for (const m of t.matchAll(CITE)) { const x = by.get(m[2]); out += b(t.slice(last, m.index)); out += x?.url && x.kind !== "product" ? `<a class="cite" href="${esc(x.url)}" data-claim-id="${esc(x.id)}" rel="${x.kind === "official" ? "noopener" : "nofollow noopener"}">${b(m[1])}</a>` : `<span data-claim-id="${esc(m[2])}">${b(m[1])}</span>`; last = m.index + m[0].length; }
  return out + b(t.slice(last));
}
export const slugOfTitle = (t) => straight(t).toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70).replace(/-[^-]{0,3}$/, (x) => (x.length < 2 ? "" : x));
/** the sources the article really cites, one line per page */
export function sourcesOf(a, facts) {
  const by = new Map(facts.map((x) => [x.id, x])), used = [...new Set([...unitsOf(a), ].flatMap((u) => citesIn(u.text)))].map((id) => by.get(id)).filter((x) => x?.url), out = new Map();
  for (const x of used) { const k = x.url; const r = out.get(k) ?? { url: x.url, source: x.source, readOn: x.readOn, kind: x.kind, claims: [] }; r.claims.push(x.id); if (x.readOn < r.readOn) r.readOn = x.readOn; out.set(k, r); }
  return [...out.values()];
}
/** the finished page: the client's own design (the one builder's header and footer), the article inside */
export function renderArticle(a, { facts, design = null, cta, url, on, author, person = null /* RR-493 rule 6: the real person the client named; never made up */, made = false, stamp = "Draft — not published" }) {
  const by = new Map(facts.map((x) => [x.id, x])), r = (t) => rich(t, by), label = COUNTED_LABEL[a.format] ?? null; let k = 0;
  const button = `<p class="cta-row" data-cta><a class="cta" href="${esc(cta.href)}">${esc(cta.label)}</a></p>`;
  const block = (b) => ({ p: () => `<p>${r(b.text)}</p>`, why: () => `<p><strong>Why it hurts:</strong> ${r(b.text)}</p>`, fix: () => `<p><strong>The fix:</strong> ${r(b.text)}</p>`, before: () => `<p class="example"><strong>Before:</strong> ${r(b.text)}</p>`, after: () => `<p class="example"><strong>After:</strong> ${r(b.text)}</p>`,
    quote: () => `<blockquote><p>${r(b.text)}</p></blockquote>`, list: () => `${clean(b.text) ? `<p>${r(b.text)}</p>` : ""}<ul>${(b.items ?? []).map((x) => `<li>${r(x)}</li>`).join("")}</ul>`, numbers: () => `${clean(b.text) ? `<p>${r(b.text)}</p>` : ""}<ol>${(b.items ?? []).map((x) => `<li>${r(x)}</li>`).join("")}</ol>` })[b.type]();
  const table = a.table?.rows?.length ? `<table class="cmp"><caption>${esc(clean(a.table.caption) || a.h1)}</caption><thead><tr><th scope="col"></th>${a.table.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead><tbody>${a.table.rows.map((row) => `<tr><th scope="row">${esc(row.label)}</th>${row.cells.map((c) => `<td>${r(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : "";
  const secs = (a.sections ?? []).map((s) => `<section><h2>${s.counted && label ? `${label} ${++k}: ` : ""}${esc(clean(s.h2))}</h2>${s.blocks.map(block).join("")}</section>`), mid = Math.max(0, secs.length - (secs.length > 4 ? 1 : 0));
  const sources = sourcesOf(a, facts);
  const main = `<style data-article-css>${ARTICLE_CSS}</style><article class="av-article" data-article data-format="${esc(a.format)}"><h1>${esc(a.h1)}</h1><p class="byline">By ${person ? `${esc(person)}, ` : ""}${esc(author)} · <time datetime="${esc(on)}">${esc(on)}</time></p>`
    + `<div class="hook">${a.hook.map((l) => `<p>${r(l)}</p>`).join("")}</div><section class="answer"><h2>${esc(clean(a.questionShown || a.question))}</h2><p data-answer>${r(a.answer)}</p></section>`
    + (clean(a.softCta) ? `<p class="soft-cta">${r(a.softCta)} <a href="${esc(cta.href)}">${esc(cta.label)}</a></p>` : "") + (clean(a.verdict) && a.format !== "vs" ? `<section><p class="verdict"><strong>The verdict:</strong> ${r(a.verdict)}</p></section>` : "")
    + (a.format === "vs" ? `<section><h2>The facts, side by side</h2>${table}<p class="verdict"><strong>The verdict:</strong> ${r(a.verdict)}</p></section>` : table ? `<section>${table}</section>` : "")
    + secs.slice(0, mid).join("") + `<section class="offer"><p>${r(a.mainCta)}</p>${button}</section>` + secs.slice(mid).join("")
    + `<section class="faq"><h2>Questions people ask</h2>${a.faq.map((q) => `<h3>${esc(clean(q.question))}</h3><p>${r(q.answer)}</p>`).join("")}</section>` + (clean(a.finalCta) ? `<section class="offer"><p>${r(a.finalCta)}</p>${button}</section>` : "")
    + `<section class="sources"><h2>Sources</h2><ul>${sources.map((s) => `<li data-claims="${esc(s.claims.join(" "))}"><a href="${esc(s.url)}" rel="nofollow noopener">${esc(s.source)}</a>${KIND_NOTE[s.kind] ? ` (${KIND_NOTE[s.kind]})` : ""}, read ${esc(s.readOn)}</li>`).join("")}</ul></section>${made ? `<p class="meta">How this was made: written with an AI assistant from the sources listed above. ${person ? `${esc(person)} answers` : `${esc(author)} answers`} for it.</p>` : ""}</article>`;
  const ld = JSON.stringify([{ "@context": "https://schema.org", "@type": "BlogPosting", headline: a.h1, description: a.description, datePublished: on, dateModified: on, author: person ? { "@type": "Person", name: person } : { "@type": "Organization", name: author }, publisher: { "@type": "Organization", name: author }, mainEntityOfPage: url },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: a.faq.map((q) => ({ "@type": "Question", name: clean(q.question), acceptedAnswer: { "@type": "Answer", text: plainOf(q.answer) } })) }]).replace(/</g, "\\u003c");
  const page = renderJoined({ title: a.title, stamp, items: [], design }), put = (h, re, w) => h.replace(re, () => w);
  let html = put(page, /<main>[\s\S]*<\/main>/, `<main>${main}</main>`); html = put(html, /<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${ld}</script>`);
  return put(html, /<\/title>/, `</title><meta name="description" content="${esc(a.description)}">`);
}
