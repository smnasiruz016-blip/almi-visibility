/**
 * 🔴 RR-355 (owner, reading AlmiOET's 1.15.8 drafts: 31 of 32 showed ✅ and none could be published — "OET Reading" showed Listening scores
 * for Ireland, a card "0 to", one card twice, one question answered; "OET in Pakistan" showed "AUD 1" (a cut piece of a State Bank rate),
 * "2026, OET", two different PKR amounts and research notes such as "the October M2M page is blocked by Cloudflare") · THE SIXTH CHECK,
 * "GOOD TO READ". The five checks ask "does every fact have a source"; this one asks "is this page good to read". A page that fails it
 * never gets ✅, and the client reads why in one plain line.
 *   a) on topic — every card and answer is about the page's own subject (a Reading page about Reading; a country page about that country);
 *   b) no broken cards — no cut-off piece ("AUD 1", "0 to", "2026, OET"), no bare number without its meaning, no card twice;
 *   c) no internal notes — research notes, blocked-page notes and source debates never reach a page;
 *   d) one value per thing — one converted amount and one rate per currency, never a rate from a central bank's page (owner: one
 *      exchange-rate service for every page);
 *   e) enough real help — at least three questions answered, with real answers;
 *   f) plain English — short sentences, no machine words.
 * Also here: LOOKS LIKE YOUR SITE (Rule 1) and the country page's FIVE THINGS (Rule 3) and the profession page's three (Rule 4).
 * Pure: the page's HTML in, the problems out.
 */
import { countriesIn } from "./world.mjs";
import { HONEST } from "./answer-ladder.mjs"; // RR-366
import { professionsRegistered } from "./page-plan.mjs"; // RR-365
import { CORE, KIND, coreOf } from "./page-types.mjs"; // RR-362: one place per rule
export const QUALITY_GATE = "F";
export const LOOK_GATE = "G";
export const SUBTESTS = Object.freeze(["Listening", "Reading", "Writing", "Speaking"]);
export const MIN_ANSWERED = 3;
export const MIN_ANSWER_WORDS = 120;

/* c) a research note, a blocked-page note, a source debate — words a reader of the page should never see */
export const NOTE = /\bblocked by\b|\bcloudflare\b|\bcaptcha\b|\bin this file\b|\bthis file\b|\bthe one that matters\b|\bM2M\b|\brevaluation rate\b|\bthe (?:fetched|cached) page\b|\bas printed\b|\bthis is dated\b|\bcheck the current\b|\bnot (?:yet )?(?:read|fetched|verified)\b|\bcould not (?:be )?(?:read|fetched|opened|verified)\b|\bstates? no [A-Z]{3}\b|\bstate no [A-Z]{3}\b|\bno [A-Z]{3} (?:price|fee) on\b|\bdoes NOT state\b|\bnumbersMissing\b|\bverdict\b|\bquote not found\b|\bTODO\b|\bFIXME\b|\bper the (?:file|research)\b|\b(?:the )?latest [A-Z]{3} figure\b|\bpage is (?:down|blocked|gone)\b|\bHTTP (?:403|404|500)\b|\bpages? also show\b|\bit names no (?:list|date|price)\b|\bthe file (?:says|lists|gives)\b/i;
/* d) a central bank's page: never the source of a rate on a page (owner: the same ONE exchange-rate service for every page) */
export const CENTRAL_BANK = /(?:^|\.)(?:sbp\.org\.pk|centralbank\.go\.ke|centralbank\.ae|bot\.go\.tz|qcb\.gov\.qa|sama\.gov\.sa|rba\.gov\.au|bankofengland\.co\.uk|rbi\.org\.in|bsp\.gov\.ph|cbn\.gov\.ng|ecb\.europa\.eu|rbnz\.govt\.nz|mas\.gov\.sg|federalreserve\.gov|bankofcanada\.ca|cbe\.org\.eg|bb\.org\.bd|nrb\.org\.np|cbsl\.gov\.lk)$/i;
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
export const centralBankLink = (u) => CENTRAL_BANK.test(hostOf(u));

/* RR-356 (owner: "say it plainly — Writing C+ (300), the other three B (350)"): "Grade B in three components and C+ in one (table: Listening B,
 * Reading B, Writing C+, Speaking B)" → "Writing C+ (300), the other three B (350)" — each grade with its own score on OET's 0–500 scale */
const GRADE_SCORE = { A: 450, B: 350, "C+": 300, C: 200 };
export function plainScores(text) {
  return String(text ?? "").replace(/(?:minimum |at least )?grade ([ABC]\+?)(?: \((\d{3})\))? in three (?:components|sub-tests|sections) and ([ABC]\+?)(?: \((\d{3})\))? in (?:one|any one)(?: \(table: ([^)]*)\))?/i, (m, g1, s1, g2, s2, table) => {
    const odd = table ? [...table.matchAll(/(Listening|Reading|Writing|Speaking) ([ABC]\+?)/g)].find((x) => x[2] === g2)?.[1] ?? null : null;
    /* 🔴 Q&A LAW 4.3 (RR-378b; supersedes RR-356 here): a score only where the source gives it. CORU's podiatry line says "Grade B" with no number: the page said "B (350)", and the second judge failed it */
    const low = s2 ? `${g2} (${s2})` : g2, high = s1 ? `${g1} (${s1})` : g1;
    return odd ? `${odd} ${low}, the other three ${high}` : `${high} in three sub-tests and ${low} in one`;
  });
}

/** a fact's text with its notes taken out: a sentence (or a bracket) that is a note goes; what is left is the fact. "" when nothing is left */
export function cleanFact(text) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim().replace(/^[\p{L}-]+ (?:federal )?wrinkle:\s*(\p{L})/u, (m, c) => c.toUpperCase()); /* RR-367: "India-distinct federal wrinkle:" is a researcher's aside, not the page's voice */
  const noBrackets = t.replace(/\s*\(([^()]*)\)/g, (m, inner) => (NOTE.test(inner) ? "" : m));
  const kept = noBrackets.split(/(?<=[.!?])\s+(?=[A-Z0-9("'])/).filter((s) => !NOTE.test(s) || HONEST.test(s)); /* RR-370b: the owner's honest line stays, with its reason */
  return kept.join(" ").replace(/\s+([.,;])/g, "$1").trim();
}

/* b) a card that is a cut-off piece, or a number without its meaning */
const MONEY = /^(?:[A-Za-z ]+ — )?(?:AUD|A\$|AU\$|US\$|USD|GBP|£|EUR|€|PKR|INR|NGN|PHP|SGD|AED|NZD|Rs\.?)\s?\$?\s?(\d[\d,]*(?:\.\d+)?)\s*$/i;
export function brokenCard(value) {
  const v = String(value ?? "").replace(/\s+/g, " ").trim();
  if (v.length < 3) return "it is empty";
  if (/(?:\b(?:to|and|or|of|from|in|for|the|a|an|with|by|at)|[,:;–—-])$/i.test(v)) return `"${v}" is cut off`;
  if (/^(?:excluding|except(?: for)?|including|unless|without|not including|depending on)\b/i.test(v)) return `"${v}" is only a condition, the fact itself is missing`; /* RR-493: "excluding Quebec" stood as the whole answer to what study in Canada costs */
  if (/^[\d.,\s%+\-–()]+$/.test(v)) return `"${v}" is a number without its meaning`;
  const m = MONEY.exec(v); if (m && Number(m[1].replace(/,/g, "")) < 10) return `"${v}" is a cut piece of a longer figure`;
  const nums = (v.match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[,.]+$/, ""));
  if (nums.length && nums.every((n) => /^(?:19|20)\d\d$/.test(n)) && !/\b(?:since|from|until|in|on|after|before)\b/i.test(v)) return `"${v}" holds only a year — it says nothing`;
  return null;
}
/** the card's value without the place it names ("Pakistan — AUD 587" and "AUD 587" are the same card) */
const cardKey = (v) => String(v ?? "").replace(/^[A-Za-z ]+ — /, "").replace(/\s+/g, " ").trim().toLowerCase();

const decode = (s) => String(s ?? "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const textOf = (h) => decode(String(h ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const ownMain = (html) => { const h = String(html ?? ""); const m = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(h); return (m ? m[1] : h).replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, " "); };
/** what a page shows a reader: its title, its cards, its answers (each item's question and its answer lines), its parts, every line of text */
export function readPage(html) {
  const main = ownMain(html);
  const title = textOf(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(main)?.[1] ?? "");
  const cards = [...main.matchAll(/<li class="card"[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => ({ label: textOf(/<span class="k">([\s\S]*?)<\/span>/i.exec(m[1])?.[1]), value: textOf((/<span class="v">([\s\S]*?)<\/span>(?=\s*<a|\s*$)/i.exec(m[1]) ?? /<span class="v">([\s\S]*?)<\/span>/i.exec(m[1]))?.[1]?.replace(/<small[\s\S]*?<\/small>/gi, "")) }));
  const answerOf = (p) => textOf(p.replace(/<a class="src"[\s\S]*?<\/a>|<span class="src">[\s\S]*?<\/span>/gi, ""));
  const items = [...main.matchAll(/<details data-need-id="([^"]*)"[^>]*>([\s\S]*?)<\/details>/gi)].map((m) => ({ id: m[1], question: textOf(/<summary>([\s\S]*?)<\/summary>/i.exec(m[2])?.[1]), answers: [...m[2].matchAll(/<p data-claim-id="[^"]*">([\s\S]*?)<\/p>/gi)].map((p) => answerOf(p[1])).filter(Boolean) }));
  const parts = [...main.matchAll(/<section data-part="([^"]*)">([\s\S]*?)<\/section>/gi)].map((m) => ({ part: m[1], lines: [...m[2].matchAll(/<li>([\s\S]*?)<\/li>/gi)].map((l) => answerOf(l[1])) }));
  const top = textOf(/<p class="answer"[^>]*>([\s\S]*?)<\/p>/i.exec(main)?.[1] ?? "");
  const tables = [...main.matchAll(/<table\b[\s\S]*?<\/table>/gi)].map((m) => textOf(m[0]));
  const links = [...String(html ?? "").matchAll(/<a\b[^>]*href="([^"]+)"/gi)].map((m) => decode(m[1]));
  return { title, cards, items, parts, top, tables, links, text: textOf(main.replace(/<section class="related">[\s\S]*?<\/section>|<p class="stamp">[\s\S]*?<\/p>/gi, " ")) };
}

const has = (s, w) => new RegExp(`(?<![\\p{L}])${String(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "iu").test(String(s ?? ""));
/**
 * The page's topic: { kind, subtest?, country?, people: [words], otherPeople: [[words]] } — from the title and the plan's kind.
 * `people` = { profession: "nurses" } (desktop/recognition.mjs PEOPLE_WORD).
 */
export function topicOf({ title = "", kind = null, country = null, profession = null, people = {} }) {
  const subtest = SUBTESTS.find((s) => has(title, s)) ?? null;
  const c = country ?? (kind === "country" ? countriesIn(title)[0] ?? null : null);
  const mine = profession ? [people[profession], profession].filter(Boolean) : [];
  return { kind, subtest, country: c, people: mine, otherPeople: Object.entries(people).filter(([p]) => p !== profession).map(([p, w]) => [w, p]) };
}
/** a) is a line about the page's own topic? → null, or why not */
/* 🔴 RR-367 (found reading the pages: India's document rule ended "State nursing-council verification is a separate step", and took the whole rule off the dentists' page): a shared rule keeps its sentences up to the first that belongs to another profession; a line that opens with another profession's matter is not this page's. A sentence too long to read splits where the source put its semicolon */
export function ownPart(line, t) {
  const text = String(line ?? ""), parts = text.split(/(?<=[.!?])\s+(?=[A-Z0-9("'])/), cut = offTopic(text, t) ? parts.findIndex((s) => offTopic(s, t)) : -1;
  if (cut === 0) return null;
  const kept = cut > 0 ? parts.slice(0, cut) : parts;
  return kept.map((s) => (s.split(/\s+/).length > 45 ? s.replace(/;\s+(\p{L})/gu, (m, x) => `. ${x.toUpperCase()}`) : s)).join(" ");
}
export function offTopic(line, t) {
  const s = String(line ?? ""), places = countriesIn(s);
  if (t.subtest) {
    /* a sub-test is named with its capital ("Reading"); "reading time" in a Writing line is not the Reading test */
    const named = (x) => new RegExp(`(?<![\\p{L}])${x}(?![\\p{L}])`, "u").test(s);
    const others = SUBTESTS.filter((x) => x !== t.subtest && named(x));
    if (!named(t.subtest) && others.length) return `it is about ${others.join(" and ")}, not ${t.subtest}`;
    if (places.length) return `it is ${places[0]}'s requirement, not about the ${t.subtest} test itself`;
  }
  if ((t.kind === "country" || t.kind === KIND.destination) /* RR-362: where they want to work */ && t.country && places.length && !places.includes(t.country)) return `it is about ${places[0]}, not ${t.country}`;
  /* RR-369 Part 5 (OET for Radiographers: "OET is made for 12 healthcare professions: medicine, nursing …" read as "about nurses"): a list of the professions is about no one of them */
  if ((t.kind === "profession" || t.kind === KIND.destination || t.kind === KIND.origin) && t.people.length && t.otherPeople.filter((ws) => ws.some((w) => has(s, w))).length >= 3) return null;
  if ((t.kind === "profession" || t.kind === KIND.destination || t.kind === KIND.origin) && t.people.length && !t.people.some((w) => has(s, w))) { const other = t.otherPeople.find((ws) => ws.some((w) => has(s, w))); if (other) return `it is about ${other[0]}, not ${t.people[0]}`; }
  return null;
}

const words = (s) => String(s ?? "").split(/\s+/).filter((w) => /\p{L}/u.test(w));
const SHARED_OFFICE = /\bregisters\b.* — https?:\/\/| — https?:\/\/\S+\.?$/;
const MACHINE = /\bundefined\b|\bnull\b|\bNaN\b|\[object |\{|\}|\brr\d{3}\b|\bclaimId\b|\bslug\b|\bpayload\b|\bJSON\b|_[a-z]+_/;
/**
 * THE SIXTH CHECK. `html` = the page; `topic` = topicOf(…). → { pass, problems: [{ check: "a".."f", line }] } — each line in plain words.
 */
export function goodToRead(html, topic) {
  const p = readPage(html), problems = [], add = (check, line) => { if (!problems.some((x) => x.check === check)) problems.push({ check, line }); };
  const lines = [...p.cards.map((c) => c.value), p.top, ...p.items.flatMap((i) => i.answers), ...p.parts.flatMap((x) => x.lines)].filter(Boolean);
  /* a) on topic */
  for (const l of lines) { const why = HONEST.test(l) ? null : offTopic(l, topic); if (why) { add("a", `Off topic: "${l.slice(0, 70)}${l.length > 70 ? "…" : ""}" — ${why}.`); break; } }
  /* b) broken or doubled cards */
  for (const c of p.cards) { const why = brokenCard(c.value); if (why) { add("b", `A broken fact card: ${why}.`); break; } }
  const seen = new Set(); for (const c of p.cards) { const k = cardKey(c.value); if (seen.has(k)) { add("b", `The same fact card twice: "${c.value}".`); break; } seen.add(k); }
  /* c) internal notes */
  /* RR-367: the owner's own honest line ("could not be read on DATE; this is still being looked for") is no research note */
  const sayHonest = new RegExp(`[^.]*(?:${HONEST.source})[^.]*\\.?`, "g"), bare = String(p.text).replace(sayHonest, " ");
  const note = lines.find((l) => !HONEST.test(l) && NOTE.test(l)) ?? (NOTE.test(bare) ? (bare.match(new RegExp(`[^.]{0,60}${NOTE.source}[^.]{0,40}`, "i"))?.[0] ?? "a note") : null);
  if (note) add("c", `A research note reached the page: "${String(note).trim().slice(0, 80)}" — readers must never see notes.`);
  /* d) one value per thing */
  const amounts = new Map();
  for (const m of p.text.matchAll(/\b([A-Z]{3})\s?≈\s?([\d,]{3,})|\b(?:about|≈)\s([\d,]{3,})\s([A-Z]{3})\b/g)) { const cur = m[1] ?? m[4], n = (m[2] ?? m[3]).replace(/,/g, ""); if (cur === "AUD" || cur === "USD") continue; (amounts.get(cur) ?? amounts.set(cur, new Set()).get(cur)).add(n); }
  for (const [cur, set] of amounts) if (set.size > 1) { add("d", `Two different ${cur} amounts on one page (${[...set].map((n) => Number(n).toLocaleString("en-US")).join(" and ")}) — a page shows one.`); break; }
  const rates = new Set([...p.text.matchAll(/\b1 AUD = ([\d.]+) ([A-Z]{3})\b|\bAUD 1 = ([A-Z]{3}) ([\d.]+)/g)].map((m) => `${m[2] ?? m[3]}:${Number(m[1] ?? m[4]).toFixed(2)}`));
  if (rates.size > new Set([...rates].map((r) => r.split(":")[0])).size) add("d", "Two different exchange rates on one page — a page uses one rate, from one service.");
  if (p.links.some(centralBankLink)) add("d", "A rate from a central bank's page — every page uses the same one exchange-rate service.");
  /* e) enough real help */
  const answered = p.items.filter((i) => i.answers.length).length + p.parts.filter((x) => x.lines.length && /question/.test(x.part)).length;
  const answerWords = words([p.top, ...p.items.flatMap((i) => i.answers), ...p.parts.flatMap((x) => x.lines)].join(" ")).length;
  /* R7 (owner, after v3 §14): NO fixed word or answer minimum — whether the intent is answered is the completeness check (desktop/seo-pages.mjs);
   * here only an empty page, or FILLER (the same sentence said twice to look deeper), fails */
  const said = new Map(); for (const s of lines.filter((l) => !p.cards.some((c) => c.value === l)) /* RR-363: a card may say a fact whole, beside its answer */.flatMap((l) => l.split(/(?<=[.!?])\s+/)).filter((s) => !HONEST.test(s) /* RR-366: the owner's own words for "not found", one per question */ && !/^(?:Whether it is the registering body|Office for )/.test(s) && !SHARED_OFFICE.test(s) /* RR-367 R-B: one office may serve several professions */).map((s) => s.trim().toLowerCase()).filter((s) => words(s).length >= 6)) said.set(s, (said.get(s) ?? 0) + 1);
  const filler = [...said].find(([, n]) => n > 1)?.[0];
  if (!answered) add("e", "Empty — it answers no question yet.");
  else if (filler) add("e", `Filler — the same sentence twice: "${filler.slice(0, 70)}".`);
  /* f) plain English */
  const sentences = lines.flatMap((l) => l.split(/(?<=[.!?])\s+/)).filter((s) => words(s).length);
  const long = sentences.find((s) => words(s).length > 55), avg = sentences.length ? sentences.reduce((n, s) => n + words(s).length, 0) / sentences.length : 0;
  const machine = lines.find((l) => MACHINE.test(l));
  if (machine) add("f", `Machine words a reader would not understand: "${machine.slice(0, 60)}".`);
  else if (long || avg > 32) add("f", "Sentences too long to read easily — split them.");
  return { pass: problems.length === 0, problems };
}

/* Rule 3 · a country page's five things (owner, decided): the fee in its currency FIRST, its questions with answers, its test centres, each
 * profession's council there, a rule of its own. Each is a part of the page (its item's id ends with the part's name) — a missing one named. */
export const COUNTRY_PARTS = CORE.exam[KIND.country];
/* Rule 4 · a profession page's three: the score each council asks (by country), what the Writing letter is for it, its own questions */
export const PROFESSION_PARTS = CORE.exam[KIND.profession];
/* RR-362 (R3, R5, R6): the core questions of every page type, read from the page itself; a heading that is a question people ask (`asked`) answers "the questions people ask" */
export function partsMissing(html, kind, { localCurrency = null, asked = [], questionsWanted = false, leftOff = [] } = {}) {
  const want = coreOf(kind); if (!want) return [];
  const p = readPage(html), have = new Set(p.items.filter((i) => i.answers.length).map((i) => (/--([a-z]+)\d*$/.exec(i.id) ?? [])[1]?.replace(/^questionsa$/, "questions")).filter(Boolean));
  if (p.items.some((i) => i.answers.length && asked.includes(i.question))) have.add("questions");
  /* RR-369 Part 4: marked for the collector: no question of ours stands in for it, and the page stays */
  /* 🔴 RR-374: a part left off because no official page answers it: the page stays, and is on the owner's list */
  const missing = Object.entries(want).filter(([k]) => !have.has(k) && !(k === "questions" && questionsWanted) && !leftOff.includes(k) && !leftOff.includes(k.replace(/s$/, ""))).map(([, v]) => v);
  /* 🔴 RR-365 + the owner's rule of 27 Oct (a country's councils = nursing and medicine first): the United States listed six other councils and stood ✅: a list without them is named, never invented */
  if (kind === "country" && have.has("councils") && !leftOff.includes("councils")) { const lines = p.items.filter((i) => /--councils\d*$/.test(i.id)).flatMap((i) => i.answers), lack = [["nursing", "the nurses' council"], ["medicine", "the doctors' council"]].filter(([k]) => !lines.some((l) => professionsRegistered(l).includes(k))).map(([, w]) => w); if (lack.length) missing.push(lack.join(" and ")); }
  /* the fee in the country's own currency is the FIRST card */
  if (kind === "country" && localCurrency && !missing.includes(want.fee) && !new RegExp(`^${localCurrency}\\b`).test(p.cards[0]?.value ?? "")) missing.unshift(`${want.fee} as the first fact card`);
  return missing;
}

/* Rule 1 · LOOKS LIKE YOUR SITE: the page carries the site's own header, footer and styles (read from the site), or it is created inside the
 * site's own theme (WordPress, Shopify). Otherwise it never gets ✅ — "This page does not look like your site yet." */
export const NOT_YOUR_LOOK = "This page does not look like your site yet.";
export const THEME_TARGETS = new Set(["wordpress", "shopify"]);
export function looksLikeSite(html, { target = null } = {}) {
  if (THEME_TARGETS.has(target)) return { pass: true, how: "it is created inside your site's own theme" };
  const h = String(html ?? "");
  const ok = /<(?:header|nav)\b[^>]*data-site-shell/i.test(h) && /<footer\b[^>]*data-site-shell/i.test(h) && /data-site-style/i.test(h);
  return ok ? { pass: true, how: "it carries your site's own header, footer and styles" } : { pass: false, why: NOT_YOUR_LOOK };
}
