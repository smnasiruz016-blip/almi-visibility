/**
 * 🔴 RR-307 C · "CREATE SEO PAGES": plan pages from REAL demand, by the engine's own page rule, and build DRAFTS judged by the five gates.
 *   · DEMAND: the searches and questions Visibility gathered for this product — the client's Search Console (connected or its export), its
 *     search-data files, the questions under its videos and under the videos that do well on its topics — each kept with its source.
 *   · ANSWERS: only from the client's OWN pages, each answer line with that page as its source and the day it was read. A need with no
 *     sourced answer is REFUSED (the engine's law: every answer line needs its source and its checked date) and says what is missing.
 *   · THE PAGE RULE (src/page/one-builder.mjs planNewPages — existing page first): when one of the client's pages already holds the answer,
 *     the plan says IMPROVE THAT PAGE (a section of it) — never a second page competing with it.
 *   · DRAFTS: rendered by the engine's ONE page renderer, in the client's design when it could be read; judged by ALL FIVE GATES
 *     (src/page/page-gates.mjs) — each failing check named. NOTHING is published or submitted: drafts stay in the product's own folder.
 *   · The daily ARTICLE is the best next draft; SOCIAL POSTS are written from an article (src/page/social-posts.mjs); the MONTHLY REPORT is
 *     the engine's own (src/report/monthly-report.mjs).
 * Pure: everything is handed in.
 */
import { recleanCoverage, coversByMeaning } from "./coverage.mjs"; // RR-359: only real subtopics, covered by meaning
import { COUNTRIES as WORLD_COUNTRIES } from "./world.mjs";
import { planNewPages, buildNewPages, gateInput, THIN_MARK, COPY_MARK, asPublished } from "../src/page/one-builder.mjs";
import { pageFaults, setFaults } from "./page-law.mjs"; // RR-378b: the Q&A law's publish gate
import { allGates, GATES } from "../src/page/page-gates.mjs";
import { linksCheck, MIN_INTERNAL_LINKS } from "../src/page/joined-page.mjs";
import { CHECK } from "../src/page/draft-render.mjs";
import { postsForArticle } from "../src/page/social-posts.mjs";
import { monthlyReport, searchFromExport } from "../src/report/monthly-report.mjs";
import { validateDesign } from "../src/questionnaire/product-questionnaire.mjs";
import { GUIDANCE } from "../config/guidance/guidance-read.mjs";
import { createHash } from "node:crypto";
import { tokens } from "./youtube-advice.mjs";
import { properNames } from "./youtube-niche.mjs";
import { countriesIn, destinationsIn } from "./world.mjs";
import { cleanAnswer, wholeSentences } from "./web-text.mjs";
import { datesOf } from "./site-scan.mjs"; // RR-386: "Last checked" = the oldest fact date
import { KIND, TYPE_OF_KIND, clearQuestion } from "./page-types.mjs"; // RR-362
import { firstPersonIn } from "./source-links.mjs"; // RR-370 item 7
import { summaryFault, fitCard, fitParts, answerFitWhy, partFitWhy, cardFaultOf, ownSiteAnswer, bodyOfUnknownPlace, ownSiteFactWhy, mergeSameNeeds, oneFactOnce, oneSentenceOnce, numbersWithoutFact, BUILT_FOR_THE_PAGE } from "./truth-checks.mjs"; // RR-363: R15; RR-366
import { questionOffIntentWhy, suggestionWhy } from "./page-types.mjs"; // RR-366
import { blocksOfHtml, blocksCompared } from "./blocks.mjs"; // RR-363: R15
import { readPage } from "./page-quality.mjs";
import { shortCard } from "./exam-plan.mjs";
import { professionIn } from "./page-plan.mjs";
import { HONEST as LADDER_HONEST } from "./answer-ladder.mjs";
import { holdsNote, withoutNotes, datedQuestionWhy } from "./empty-answers.mjs"; // RR-374; RR-378
import { goodToRead, topicOf as pageTopicOf, offTopic, ownPart, partsMissing, looksLikeSite, cleanFact, brokenCard, QUALITY_GATE, LOOK_GATE } from "./page-quality.mjs"; // RR-355
import { PEOPLE_WORD, inCountry } from "./recognition.mjs";
import { pageFaults as ruleFaults } from "./page-rules.mjs"; // RR-493: the generator rules
import { linkLanguages, languagePath } from "./language-pages.mjs"; // RR-493 PSEO-03
import { ownShare, ownLine, nearCopies } from "./page-evidence.mjs"; // RR-492 PSEO-02; RR-493
import { CF_PROFESSIONS } from "./country-facts.mjs";
import { duplicationReview, freshness, covers } from "./recipe.mjs"; // RR-356 the recipe

/*
 * RR-318 B4 · THE SAMENESS GATE (owner: "OET Requirements for Ireland" and "OET Score for Ireland" were two pages for ONE need; Google calls
 * many pages for the variations of one question "scaled content abuse"). Two searches are ONE page when they are about the same country (the
 * country a person goes to — never the one they come from) and share the same subject ("oet"), whatever the asking words ("requirements",
 * "score", "accepted", "for nurses"): the country's page holds every such question, each profession as a section inside it.
 */
const ASKING = new Set(["requirement", "requirements", "required", "require", "score", "scores", "minimum", "need", "needed", "needs", "accepted", "accept", "accepts", "acceptance", "recognised", "recognized", "recognition", "valid", "band", "bands", "grade", "grades", "pass", "passing", "mark", "marks", "result", "results", "rules", "rule", "registration", "register", "nurses", "nurse", "nursing", "doctors", "doctor", "medicine", "dentists", "pharmacists", "midwives", "for", "in", "to", "is", "the", "a", "what", "how", "much", "do", "does", "i", "you", "of"]);
const namesSubject = (s, subject) => Boolean(subject) && new RegExp(`(?<![\\p{L}\\p{N}])${String(subject).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(s);
export function sameNeed(a, b, subject = null) {
  const da = destinationsIn(a), db = destinationsIn(b);
  if (!da.length || da.length !== db.length || !da.every((c) => db.includes(c))) return false;
  /* when the product's subject is known ("OET"), a search about the same country is a section of the subject's page for it ("avbc australia"
   * goes inside "OET for Australia") — never a second page for that country */
  if (namesSubject(a, subject) || namesSubject(b, subject)) return true;
  const placeWords = new Set([...da].flatMap((c) => tokens(c)).concat(tokens(String(a).match(/\b(nz|uk|uae|usa|ksa)\b/gi)?.join(" ") ?? ""), tokens(String(b).match(/\b(nz|uk|uae|usa|ksa)\b/gi)?.join(" ") ?? "")));
  const rest = (s) => new Set(tokens(s).filter((w) => !ASKING.has(w) && !placeWords.has(w)));
  const ra = rest(a), rb = rest(b);
  return [...ra].some((w) => rb.has(w));
}

export const GATE_WORDS = Object.freeze({ [GATES.A]: "not a copy of another page", [GATES.B]: "not competing with another page for the same search", [GATES.C]: "technically ready for search and AI engines", [GATES.D]: "made inside its cost", [GATES.E]: "no existing page already does the job" });
/* checks that can only be true once the page is live on the client's site (it is a draft until then) */
const AFTER_PUBLISHING = /^(listed in the sitemap|a URL not in the plan is 404|internal links in)$/;
/* RR-336 (beta-g decision, Gate C): a draft links at least MIN_INTERNAL_LINKS of the client's pages when the site has that many related pages
 * (the pages built with it, and the site's own pages on the same topic); with fewer, a short list is a warning, never a block.
 * Counted in the page's own text: navigation, header and footer links are not internal links of the page. */
const topicOf = (s) => new Set(tokens(s).filter((w) => !ASKING.has(w)));
export const siteRelatedPages = (site) => { const home = String(site.origin ?? "").replace(/\/$/, "");
  return (question) => { const t = topicOf(question); return (site.pages ?? []).filter((p) => p.url && p.url.replace(/\/$/, "") !== home && [...topicOf(`${p.title ?? ""} ${p.h1 ?? ""}`)].some((w) => t.has(w))).map((p) => ({ href: p.url, label: p.h1 || p.title || p.url })); }; };
export function linksGate(html, url, builtUrls, related) {
  const own = String(html ?? "").replace(/<(nav|header|footer)\b[\s\S]*?<\/\1>/gi, " ");
  const targets = new Set([...builtUrls, ...related.map((l) => l.href)].map((u) => String(u).replace(/#.*$/, "")));
  const links = [...own.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']*)["']/gi)].map((m) => { try { return new URL(m[1], url).href.replace(/#.*$/, ""); } catch { return null; } }).filter((h) => h && h !== url && targets.has(h)).map((href) => ({ href }));
  const r = linksCheck(links);
  if (r.state === CHECK.PASS) return { block: null, warning: null };
  if (targets.size >= MIN_INTERNAL_LINKS) return { block: `at least ${MIN_INTERNAL_LINKS} internal links — it links ${r.links} of the ${targets.size} related pages on your site`, warning: null };
  return { block: null, warning: `${r.links} internal link(s): your site has ${targets.size} related page(s), fewer than ${MIN_INTERNAL_LINKS} — add links when you add related pages` };
}
const normQ = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "page";
const SHOUTED = new Set(["not", "and", "the", "for", "you", "all", "are", "but", "new", "now", "one", "our", "free", "only", "must", "will", "can", "may", "yes", "no", "or", "to", "of", "in", "on", "is", "it", "we", "do", "be", "an", "at", "by", "if", "so", "up", "as", "my", "me", "us", "how", "why", "what", "when", "who", "best", "top", "get", "pass", "test", "exam", "score"]);
/* RR-333 (buyer walk: "How much does a Dental implant cost" — from the heading "Dental implants"): a heading's FIRST word is capitalised
 * because it is first, not because it is a name — it never sets a word's casing */
export const casingOf = (site) => { const m = new Map(); for (const p of site.pages) for (const w of [p.title, p.h1, ...p.h2].flatMap((h) => String(h ?? "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(1))) if (w && w !== w.toLowerCase() && !m.has(w.toLowerCase())) m.set(w.toLowerCase(), w);
  /* RR-308: a name the site writes with capitals INSIDE its own sentences ("in New Zealand") keeps them in a page title ("OET for Nurses in new zealand" before) */
  /* RR-310: and a short name the site writes with two or more capitals (GPhC, AHPRA, AVBC, NZ) — never a common word in capitals (NOT, FREE) */
  for (const p of site.pages) for (const s of [...(p.lead ?? []), ...(p.facts ?? [])]) for (const w of String(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(1)) if ((/^\p{Lu}\p{Ll}+$/u.test(w) || (/^\p{Lu}[\p{L}]{1,5}$/u.test(w) && (w.match(/\p{Lu}/gu) ?? []).length >= 2 && !SHOUTED.has(w.toLowerCase()))) && !m.has(w.toLowerCase())) m.set(w.toLowerCase(), w);
  return m; };
/* RR-309 B2: names keep their capitals in a page's title ("Is OET accepted in canada" → "Canada") — the site's own spelling first, then known names */
/* RR-311 E2: a page title that is not a question gets title case ("AHPRA Speech Pathology"); a question keeps sentence case */
const SMALL_WORDS = new Set(["a", "an", "the", "and", "or", "for", "in", "on", "of", "to", "at", "by", "with", "from", "vs"]);
export const asQuestion = (s, casing = new Map()) => { let t = properNames(String(s).trim().replace(/\s+/g, " ").replace(/(?<![\p{L}])(nz|uk|uae|usa|ksa|nhs)(?![\p{L}])/giu, (m) => m.toUpperCase()) /* RR-318: "oet nz" → "OET NZ" */.split(" ").map((w) => casing.get(w.toLowerCase()) ?? w).join(" "));
  if (!/^(how|what|why|which|where|when|who|is|are|can|does|do|should|will)\b/i.test(t)) t = t.split(" ").map((w, i) => (i > 0 && SMALL_WORDS.has(w.toLowerCase()) ? w.toLowerCase() : w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(" ");
  return t.charAt(0).toUpperCase() + t.slice(1); };

/** The client's design from its own site (read-only), when it holds what a page needs — else null (a plain look, said so). */
export function designFromSite(site) {
  const d = site?.design; if (!d) return null;
  const cols = d.colours ?? [];
  if (cols.length < 4 || !d.menu?.length) return null;
  const design = { siteAddress: site.origin, brandName: d.siteName?.split(/[|—–-]/).pop().trim() || new URL(site.origin).hostname, logo: { wordmark: d.siteName?.split(/[|—–-]/).pop().trim() || new URL(site.origin).hostname },
    colours: { background: cols[0], primary: cols[1], ink: cols[2], text: cols[3] }, fonts: { body: "system-ui, sans-serif" },
    nav: d.menu.slice(0, 8).map((label) => ({ label, href: site.origin })), cta: { label: "Visit", href: site.origin },
    footer: { columns: [{ title: d.siteName ?? "Links", links: [{ label: "Home", href: site.origin }] }] }, basis: "READ_FROM_CLIENT_SITE", readFrom: [{ kind: "PUBLIC_SITE", ref: site.origin }] };
  return validateDesign(design).length ? null : design;
}

/** The demand: each search or question once, with its strongest source (Search Console impressions first). */
export function demandOf({ searchConsole = null, files = [], youtube = null, planned = [], own = [] }) {
  const out = new Map();
  /* RR-318 C5: the pages the client chose in "How many pages can I make?" — each confirmed by an official page */
  for (const p of planned) if (tokens(p.text).length >= 2) out.set(tokens(p.text).join(" "), { text: String(p.text).trim(), source: p.source, weight: 4 });
  const add = (text, source, weight) => { const k = tokens(text).join(" "); if (tokens(text).length < 2) return; const x = out.get(k); if (!x || x.weight < weight) out.set(k, { text: String(text).trim(), source, weight }); };
  /* RR-353 (owner: "use OUR OWN data first"): AlmiVisibility's own searches for the product — AlmiWorld's keyword service and the keyword
   * database, the client's search-data files (Keyword Planner, Bing Webmaster) — each with its own source; Search Console adds to them */
  for (const o of own) add(o.text, o.source, Number.isFinite(o.weight) ? o.weight : 4);
  for (const q of searchConsole?.queries ?? []) add(q.query, `your Search Console: seen ${q.impressions} time${q.impressions === 1 ? "" : "s"} in search (${searchConsole.window})`, 10 + Math.log10(1 + q.impressions));
  for (const f of files) add(f.phrase, `your file ${f.file} (${f.on})`, 5 + Math.log10(1 + (f.impressions ?? 0)));
  for (const q of youtube?.questions ?? []) add(q.text, q.source, 3);
  for (const t of youtube?.terms ?? []) add(t.phrase, t.from, 2);
  return [...out.values()].sort((a, b) => b.weight - a.weight);
}

/* RR-333: the kind of answer a question asks for, and what a line must hold to give it */
export const ANSWER_KINDS = Object.freeze({
  price: /[$£€₹¥]\s?\d|\b\d[\d,.]*\s?(?:USD|GBP|EUR|INR|PKR|AUD|CAD|NZD|AED|SAR|dollars?|pounds?|euros?|rupees?)\b|\b(?:USD|GBP|EUR|INR|PKR|AUD|CAD|NZD|AED|SAR)\s?\d|\bfree\b/i,
  duration: /\b\d[\d.,]*(?:\s?(?:to|-|–)\s?\d[\d.,]*)?\s?(?:minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)\b/i,
  date: /\b(?:19|20)\d\d\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s\d|\b\d{1,2}(?:st|nd|rd|th)?\s(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b(?:mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|daily|every (?:day|week|month))\b/i,
  count: /\d/,
});
const KIND_WORDS = new Set(["how", "long", "much", "many", "cost", "costs", "price", "prices", "pricing", "fee", "fees", "charge", "charges", "take", "takes", "when", "date", "day", "time"]);
export const answerKindOf = (q) => { const t = String(q ?? "").toLowerCase();
  return /\bhow long\b/.test(t) ? "duration" : /\b(?:how much|cost|costs|price|prices|pricing|fee|fees|charges?)\b/.test(t) ? "price" : /^when\b|\bwhat (?:date|day|time)\b/.test(t) ? "date" : /\bhow many\b/.test(t) ? "count" : null; };

/** The client's own sentences that answer a search: they share most of its meaning words. Each is a claim with its page and read date. */
export function answersFromSite(text, site, max = 3) {
  /* RR-333: the words that only ask for the KIND ("how long", "cost") need not stand in the answer — its kind is checked instead below */
  const kindWords = answerKindOf(text) ? KIND_WORDS : null;
  const want = new Set(tokens(text).filter((w) => !kindWords?.has(w))); if (want.size < 2) return [];
  const day = String(site.readOn).slice(0, 10);
  /* RR-318 B5 (owner: the Ireland page got a UK "HCPC" line): a search that names where it is about is answered only by a line that names
   * that same country — never a line about another one */
  const where = destinationsIn(text);
  /* RR-333 (buyer walk: "How much does a dental implant cost" was answered "takes 3 to 6 months"): a question that asks for a KIND of answer
   * — a price, a length of time, a date, a number — is answered only by a line holding that kind */
  const kind = answerKindOf(text);
  const cands = [];
  for (const p of site.pages) {
    const lines = [...p.qa.filter((x) => x.a).map((x) => cleanAnswer(x.a)), ...p.facts.map(cleanAnswer)];
    for (const line of lines) { const t = new Set(tokens(line)); let n = 0; for (const w of want) if (t.has(w)) n++; /* RR-307: an answer holds at least two thirds of the search's words — "fee in Pakistan" is never "answered" by a sentence that only shares "exam" */
      if (where.length && !countriesIn(line).some((c) => where.includes(c))) continue;
      if (kind && !ANSWER_KINDS[kind].test(line)) continue;
      const whole = wholeSentences(line, 600); // RR-318 B2: never cut mid-word
      if (n >= Math.max(2, Math.ceil(want.size * 2 / 3)) && whole) cands.push({ text: whole, link: p.url, readOn: day, score: n / want.size }); }
  }
  return [...new Map(cands.sort((a, b) => b.score - a.score).map((c) => [c.text, c])).values()].slice(0, max).map((c) => ({ claimId: `site-${createHash("sha256").update(`${c.link}|${c.text}`).digest("hex").slice(0, 16)}`, text: c.text, link: c.link, readOn: c.readOn, source: new URL(c.link).hostname }));
}

/**
 * The plan and the drafts. Returns { plan:[{ kind: NEW|SECTION|REFUSED, question, demand, answers, into?, why? }], drafts:[{ url, title, html,
 * gates, pass }], design: "your site's look" | "a plain look", notEnough }.
 */
/** 🔴 RR-374b: two pages with one description: the later one opens with its own title, cut at a word. A description the client wrote is left as it is */
export function uniqueDescriptions(built, { keep = () => false, max = 160 } = {}) {
  const RE = /(<meta name="description" content=")([^"]*)(">)/, seen = new Set(); for (const b of built) { const m = RE.exec(b.html); if (m && keep(b)) seen.add(m[2]); }
  return built.map((b) => { const m = RE.exec(b.html); if (!m || keep(b)) return b; if (!seen.has(m[2])) { seen.add(m[2]); return b; } const room = (t) => { if (t.length <= max) return t; const cut = t.slice(0, max - 1); return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 40)).replace(/&[a-z#0-9]*$/i, "").replace(/[\s,;:]+$/, "")}…`; }; let t = room(`${escH(b.title)}: ${m[2]}`); if (seen.has(t)) t = room(`${escH(b.title)} (${escH(b.url)}): ${m[2]}`); seen.add(t); return { ...b, html: b.html.replace(RE, (_, a, __, c) => `${a}${t}${c}`) }; });
}
/** 🔴 RR-378 item 6: does a related link fit the page? page / target: { country, profession, kind } (target null: not a page of this set, e.g. the client's own guide). Never another profession; another country only as the same profession's page of the same kind */
export function linkFitsPage(page, label, target = null) {
  const about = String(label ?? "").replace(/&amp;/g, "&"), other = professionIn(about);
  if (page.profession && other && other !== page.profession) return false;
  const places = WORLD_COUNTRIES.filter((c) => new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(about));
  if (!places.length || (page.country && places.includes(page.country))) return true;
  if (!page.country && !page.profession) return page.kind !== KIND.topic; /* a page that names neither (a planned page of another shape) links as before; an exam plan's topic page links no country's guide */
  if (!page.country) return Boolean(other === page.profession || target?.profession === page.profession); /* a profession's own page links its countries */
  return Boolean(target && page.profession && target.profession === page.profession && target.kind === page.kind);
}
export function seoPages({ site, searchConsole = null, files = [], youtube = null, on, max = 12, overrides = {}, official = {}, planned = [], own = [], subject = null, pagePlan = null, noWorkNotes = false, cta = null, target = null, coverageFor = null, reviewFor = null /* RR-360 */, bodies = [] /* RR-363 */, fitSubject = null /* RR-364 */, officialHost = null /* RR-366: the subject's own site, when it is not the client's */, answerFor = null /* RR-366: the ladder */ }) {
  const askAbout = fitSubject ?? subject;
  /* RR-318 B6 (owner's sourcing law: "the fact's owner answers it, with date"): a search about a country is answered FIRST by the official
   * pages Visibility read for that country (desktop/official.mjs) — each line with its body, its page and the day it was checked */
  const officialFor = (text) => destinationsIn(text).flatMap((c) => official[c] ?? []);
  if (!site?.ok) return { plan: [], drafts: [], notEnough: ["Visibility needs your website to plan pages — add it in the product's Settings, then press Check now."] };
  /* RR-319 (proof: "Make these pages" made 3 of 18 — the plan's pages were merged again with the old searches, Ireland's two rules joined,
   * the topic pages dropped): the PLAN is already one page per different answer — each planned page is its own need, its questions are its
   * "also asked", its own official claims answer it first */
  if (pagePlan?.length) {
    const needs = [], meta = new Map(), usedSite = new Map(); // a line of the client's site → how many pages it answers on (at most 3)
    const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
    for (const p of pagePlan) {
      if (p.kind === "language" && p.content?.untranslated) continue; /* RR-493: an English page under another language's name is never made */
      const qs = (p.questions ?? []).map((q) => q.question ?? q), base = `need-${p.kind === "language" ? `${slug(p.base)}-${p.lang}` : slug(p.title)}`; /* RR-493: a title in another script has no plain letters */
      /* RR-355: a page planned as a set of questions (desktop/exam-plan.mjs) — each part its own question with its own facts; the client's own
       * pages fill it further: each question people ask that one of its pages answers (on the page's own topic) becomes one more part */
      if (Array.isArray(p.items)) {
        const topic = pageTopicOf({ title: p.title, kind: p.kind, country: p.country ?? null, profession: p.profession ?? null, people: PEOPLE_WORD });
        /* one thing once: a line that says what another line of the page says (the same numbers from the same body, or most of its words) goes */
        const sig = (t) => new Set(String(t).toLowerCase().match(/[a-z]{4,}/g) ?? []), nums = (t) => (String(t).match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[,.]/g, "")).sort().join("|");
        /* a council or score line differs by its body's name only — those are never merged; a rule or centre said twice (the same fee of the same body) is */
        const same = (a, b, loose = true) => { if (a.text === b.text) return true; if (!loose) return false; const x = sig(a.text), y = sig(b.text); return Boolean(nums(a.text)) && nums(a.text) === nums(b.text) && hostOf(a.link) === hostOf(b.link) || [...x].filter((w) => y.has(w)).length / Math.max(1, Math.min(x.size, y.size)) >= 0.85; };
        const loose = (part) => !/^(councils|scores|fee)$/.test(String(part));
        /* 🔴 RR-367: an honest line ("could not be read on …") is never cleaned away nor off topic; a page's own part keeps what is its own */
        /* 🔴 RR-374: what a customer reads holds no work note */
        const clean = (cs, part = "site") => cs.flatMap((c0) => { const c = noWorkNotes && holdsNote(c0.text) ? { ...c0, text: withoutNotes(c0.text) } : c0; if (noWorkNotes && !c.text) return []; if (LADDER_HONEST.test(c.text)) return [c]; const text = cleanFact(c.text), own = BUILT_FOR_THE_PAGE.test(String(part)) ? ownPart(text, topic) : text; return own ? [{ ...c, text: own }] : []; }).filter((c) => c.text.length >= 12 && (LADDER_HONEST.test(c.text) || !offTopic(c.text, topic))).filter((c, i, all) => all.findIndex((d) => same(c, d, loose(part))) === i);
        /* 🔴 RR-363 (R15: answer fits question): a line that does not answer its own question leaves it; a question left with nothing goes */
        const leftQuestions = []; if (noWorkNotes) for (const it of p.items) if ((it.claims ?? []).length && it.claims.every((c) => !withoutNotes(c.text))) leftQuestions.push({ part: it.part, question: it.question, why: it.claims[0].text, link: it.claims[0].link ?? null });
        const fit = fitParts(p.items.map((it) => ({ ...it, question: /^scores/.test(String(it.part)) && p.profession && professionIn(it.question) && professionIn(it.question) !== p.profession ? `What ${askAbout} score is asked of ${PEOPLE_WORD[p.profession] ?? p.profession} in ${p.country ?? "this country"}?` /* RR-367: "become a nurse" on the pharmacists' page */ : it.question, claims: clean(it.claims ?? [], it.part) })).filter((it) => it.claims.length), { ownHost: (() => { try { return new URL(site?.origin ?? site?.url ?? site?.pages?.[0]?.url).hostname.replace(/^www\./, ""); } catch { return null; } })(), subject: askAbout, bodies, officialHost, requireSource: p.category === "exam" });
        let parts = fit.parts;
        /* 🔴 RR-366 Part 2: a clear question on this page's topic whose lines did not fit is not dropped: it gets its answer from the ladder. Only a question nobody asks, off this page's topic, or said twice goes, with why */
        const separate = (() => { try { return officialHost && new URL(site?.origin ?? "").hostname.replace(/^www\./, "") !== officialHost; } catch { return false; } })(), onIntent = (q) => clearQuestion(q, { place: p.kind === KIND.topic ? null : p.country ?? null }) && !questionOffIntentWhy(q, { subject: askAbout, category: p.category ?? null }) && !datedQuestionWhy(q, "", String(on).slice(0, 10)) /* RR-378 item 4 */;
        if (answerFor) { let n = 0; fit.droppedWhy = fit.droppedWhy.filter((d) => { if (d.plain || !/^(?:questions|topic|main)/.test(String(d.part ?? "questions")) /* RR-367: a page's own part is no question to look up */ || !onIntent(d.question)) return true; const a0 = answerFor(d.question, p), a = noWorkNotes && a0 ? { ...a0, claims: clean(a0.claims ?? [], "questions") } : a0; if (a0?.claims?.length && !a?.claims?.length) leftQuestions.push({ part: d.part ?? "questions", question: d.question, why: a0.claims[0].text, link: a0.claims[0].link ?? null }); if (!a?.claims?.length) return true; parts.push({ part: `questionsa${80 + n++}`, question: d.question, claims: a.claims, ladderStep: a.step }); fit.dropped = fit.dropped.filter((x) => x !== d.question); return false; }); }
        const kept = parts.flatMap((it) => it.claims);
        /* the client's own pages answer the questions people ask about it — a real question only (never a bare search wording as a heading), a
         * whole answer only (never a lone "No." whose question is not shown, never a page title), each site line on three pages at most */
        const ASKS = /^(how|what|why|which|where|when|who|is|are|can|does|do|should|will)\b/i;
        const whole = (c) => /[.!?]$/.test(c.text) && !/^(yes|no)\b/i.test(c.text) && c.text.split(/\s+/).length >= 8 && (usedSite.get(c.text) ?? 0) < 3;
        /* the page's own title is asked of the site too ("OET for Nurses" → its pages about nurses), under "What else should I know about …?" */
        /* RR-366 X3: what top pages cover and the second search bring: only clear questions on this page's intent, answered like any other */
        const fromTops = p.category === "exam" ? [...(p.coverage ?? []).map((c) => c?.topic ?? c), ...(p.second ?? []).map((x) => x?.question ?? x)].filter((x) => !suggestionWhy(x, { subject: askAbout, place: p.kind === KIND.topic ? null : p.country ?? null })) : [];
        const asks = [...[...new Set([...qs, ...fromTops])].filter((x) => ASKS.test(String(x).trim()) && clearQuestion(x, { place: p.kind === KIND.topic ? null : p.country ?? null }) /* RR-362 item 19 */ && !datedQuestionWhy(x, "", String(on).slice(0, 10)) /* RR-378 item 4 */ && !/\b(?:this|that|these|those)\s*\??$/i.test(String(x).trim()) /* RR-364: "for this?": this what? */).slice(0, 12).map((q) => ({ q, heading: `${asQuestion(String(q).trim().replace(/\s+/g, " "), casingOf(site)).replace(/[?.]*$/, "")}?` }))];
        /* RR-360 (found on the owner's data: an Australian board's rule, read from the client's own pages, on "OET for Dentists in Ireland"): a page the collectors planned for one country says only its own checked facts */
        let fromSite = 0, fromLadder = 0; for (const { q, heading, max = 2 } of p.kind === KIND.destination || p.kind === KIND.origin || p.kind === "question" ? [] : asks) { if (fromSite >= 4) break; const a = clean(answersFromSite(q, site, max + 2)).flatMap((c) => { let text = ownSiteAnswer(heading, c.text, { subject: askAbout, bodies }); if (text && p.kind === KIND.country && bodyOfUnknownPlace(text, p.country)) text = null; if (text !== c.text) fit.removed.push({ question: heading, line: c.text.slice(0, 160), why: text ? "only the part that answers it stayed" : "your own site's paragraph does not answer this" }); return text ? [{ ...c, text }] : []; }).filter(whole).filter((c) => !kept.some((d) => same(c, d))).filter((c) => { const why = separate ? ownSiteFactWhy(c.text, { subject: askAbout, bodies }) : null; if (why) fit.removed.push({ question: heading, line: c.text.slice(0, 160), why }); return !why; }).slice(0, max); if (!a.length && answerFor && onIntent(heading) && fromLadder < 3 && !parts.some((it) => String(it.question).toLowerCase() === heading.toLowerCase())) { const l = answerFor(heading, p, { allowHonest: false }); if (l?.claims?.length) { fromLadder++; parts.push({ part: `questionsa${90 + fromLadder}`, question: heading, claims: l.claims, ladderStep: l.step }); } continue; } if (!a.length || parts.some((it) => String(it.question).toLowerCase() === heading.toLowerCase()) /* RR-362: one question once */) continue; for (const c of a) { kept.push(c); usedSite.set(c.text, (usedSite.get(c.text) ?? 0) + 1); } fromSite++; parts.push({ part: `questions${50 + fromSite}` /* a question people ask, answered on the client's own pages */, question: heading, claims: a }); }
        parts = oneSentenceOnce(oneFactOnce(mergeSameNeeds(parts, { droppedWhy: fit.droppedWhy, subject: askAbout }), { droppedWhy: fit.droppedWhy })); /* RR-366 Part 5: one question, one answer */
        /* 🔴 RR-374: the last net: what the page's own builder brought (a question from Google's results, answered by the ladder) */
        if (noWorkNotes) parts = parts.flatMap((it) => { const claims = (it.claims ?? []).flatMap((c) => { const t = withoutNotes(c.text); return t.length >= 12 ? [t === c.text ? c : { ...c, text: t }] : []; }); if (!claims.length && (it.claims ?? []).length) { leftQuestions.push({ part: it.part, question: it.question, why: it.claims[0].text, link: it.claims[0].link ?? null }); return []; } return [{ ...it, claims }]; });
        if (noWorkNotes && p.profession && /^(?:fee|centres|results)/.test(String(parts[0]?.part))) { const i = parts.findIndex((x) => !/^(?:fee|centres|results)/.test(String(x.part))); if (i > 0) parts = [parts[i], ...parts.slice(0, i), ...parts.slice(i + 1)]; else if (/^fee/.test(String(parts[0]?.part)) && PEOPLE_WORD[p.profession] && p.country) parts = [{ ...parts[0], question: `How much does ${askAbout} cost for ${PEOPLE_WORD[p.profession]} in ${inCountry(p.country)}?` }, ...parts.slice(1)]; /* a thin page's description is its own */ }
        /* a part whose lines did not fit its question leaves the page with no filler: on the owner's list, no missing part */
        if (noWorkNotes) for (const it of p.items) { if (!(it.claims ?? []).length || parts.some((x) => x.part === it.part) || leftQuestions.some((x) => x.question === it.question) || !/^(?:regulator|council|councils|standing|scores|others|rules|country-rules)$/.test(String(it.part))) continue; leftQuestions.push({ part: it.part, question: it.question, why: "its line did not fit its question", link: it.claims[0].link ?? null }); }
        const first = parts[0] ?? { part: "main", question: p.title, claims: [] }, needId = `${base}--${first.part}`;
        meta.set(needId, { demand: { text: p.title, source: p.weak ? `How many pages (${p.kind}): an opportunity page — no search asks for it yet` : `How many pages (${p.kind}): answers ${qs.length} question${qs.length === 1 ? "" : "s"} people ask`, weight: 4 }, thin: p.answerLog?.thin === true /* RR-378 item 2 */, answers: parts.flatMap((it) => it.claims), alsoAsked: [], links: p.links ?? null, lastChecked: p.lastChecked ?? null, content: p.content ?? null, kind: p.kind, country: p.country ?? null, profession: p.profession ?? null, localCurrency: p.localCurrency ?? null, questionsWanted: p.questionsWanted === true, leftOff: [...new Set([...(p.leftOff ?? []), ...leftQuestions.map((x) => String(x.part).replace(/\d+$/, "").replace(/^questionsa$/, "questions"))])], leftQuestions, topic, open: p.open ?? [], ledger: p.ledger ?? null, improve: p.improve ?? null, coverage: p.coverage ?? [], serpWhy: p.serpWhy ?? null /* RR-358 */, second: p.second ?? [], asked: p.askedHeads ?? [], route: p.coverageRoute ?? null, category: p.category ?? null, blueprint: p.blueprint ?? null, fit, unreadTops: p.unreadTops ?? 0, fitCheck: p.fitCheck ?? null }); // RR-356: its research and its existing page
        needs.push({ needId, label: "DEMAND", path: `/${slug(p.title)}`, title: p.title, ownPage: p.category === "exam", question: first.question, claims: first.claims, extraItems: parts.slice(1).map((it) => ({ needId: `${base}--${it.part}`, question: it.question, claims: it.claims })) });
        continue;
      }
      const needId = base;
      /* RR-321 proof: a page planned from the list keeps ALL its own facts (a section per country) — never its first five */
      const claims = p.kind === "language" ? (p.claims ?? []).slice(0, 60).map((c) => ({ ...c, claimId: `${c.claimId}-${p.lang}` })) /* RR-493: the same facts said in another language are a page of their own, never a section of the English page */ : p.claims?.length > 5 ? p.claims.slice(0, 60) : [...(p.claims?.length ? p.claims : p.country ? official[p.country] ?? [] : []), ...answersFromSite([p.title, ...qs].join(" "), site)].slice(0, 5);
      meta.set(needId, { demand: { text: p.title, source: p.weak ? `How many pages (${p.kind}): an opportunity page — no search asks for it yet` : `How many pages (${p.kind}): answers ${qs.length} question${qs.length === 1 ? "" : "s"} people ask`, weight: 4 }, answers: claims, alsoAsked: qs, links: p.links ?? null, lastChecked: p.lastChecked ?? null, content: p.content ?? null, kind: p.kind, about: p.body ?? p.uni?.name ?? null, sample: p.sample?.check?.ok ? p.sample : null, lang: p.content?.lang ?? null, base: p.base ?? null });
      needs.push({ needId, label: "DEMAND", path: p.kind === "language" ? languagePath(slug(p.base), p.lang) : `/${slug(p.title)}`, question: p.title, claims });
    }
    return finish({ needs, meta });
  }
  const demand = demandOf({ searchConsole, files, youtube, planned, own }).slice(0, max * 3);
  if (!demand.length) return { plan: [], drafts: [], noDemand: true, notEnough: ["No searches or questions are known for this product yet — AlmiWorld's own search data had none for it. Add one more source below, then press Create SEO pages again."] };
  const needs = [], meta = new Map(), casing = casingOf(site);
  for (const d of demand) {
    const claims = [...officialFor(d.text), ...answersFromSite(d.text, site)].slice(0, 5);
    const needId = `need-${slug(d.text)}`;
    meta.set(needId, { demand: d, answers: claims });
    needs.push({ needId, label: "DEMAND", path: `/${slug(d.text)}`, question: asQuestion(d.text, casing), claims });
  }
  /* the same need asked two ways ("OET Ireland" / "OET requirements for Ireland"): its words inside the other's, or 60% shared — one page,
   * the weaker wording kept as "also asked" (never two pages competing for one search) */
  for (let i = 0; i < needs.length; i++) {
    let a = new Set(tokens(needs[i].question)); if (!a.size || needs[i].merged) continue;
    for (let j = i + 1; j < needs.length; j++) {
      if (needs[j].merged) continue;
      const b = new Set(tokens(needs[j].question)); const both = [...a].filter((w) => b.has(w)).length;
      if ([...a].every((w) => b.has(w)) || [...b].every((w) => a.has(w)) || both / new Set([...a, ...b]).size >= 0.6 || sameNeed(needs[i].question, needs[j].question, subject)) {
        /* RR-318 proof ("AVBC Australia" became the title of the Australia page): the wording that names the subject is the page's title */
        if (namesSubject(needs[j].question, subject) && !namesSubject(needs[i].question, subject)) {
          const x = needs[i]; needs[i] = needs[j]; needs[j] = x; needs[i].alsoAsked = x.alsoAsked ?? []; delete x.alsoAsked;
          for (const n of needs) if (n.merged === x.needId) n.merged = needs[i].needId;
          a = new Set(tokens(needs[i].question));
        }
        needs[i].alsoAsked = [...(needs[i].alsoAsked ?? []), needs[j].question]; needs[j].merged = needs[i].needId;
        if (!needs[i].claims.length && needs[j].claims.length) needs[i].claims = needs[j].claims;
      }
    }
  }
  for (let k = needs.length - 1; k >= 0; k--) if (needs[k].merged) { meta.get(needs[k].merged).alsoAsked = [...(meta.get(needs[k].merged).alsoAsked ?? []), needs[k].question]; needs.splice(k, 1); }
  for (const n of needs) delete n.merged;
  /* 🔴 RR-355 (owner: "a page that answers only 1 question or is thin does not get ✅ — the app fills it from collector data and the client's own
   * pages"): each page also answers the questions asked with it ("also asked") and the questions the client's own pages answer on its
   * topic — each a part of its own, with its own sourced answer from the client's pages; a question with no sourced answer is not shown */
  const topicWords = (s) => new Set(tokens(s).filter((w) => !ASKING.has(w) && !KIND_WORDS.has(w)));
  for (const n of needs) {
    if (!n.claims.length) continue;
    const t = topicWords(n.question), extra = [], day = String(site.readOn).slice(0, 10);
    /* the client's own question-and-answer pairs on this page's topic: each question with ITS OWN answer from its page (an answer the first
     * part already shows is not shown twice) */
    const pairs = site.pages.flatMap((p) => p.qa.filter((x) => x.q && x.a && clearQuestion(x.q) /* RR-365 */).map((x) => ({ q: x.q, text: wholeSentences(cleanAnswer(x.a), 600), link: p.url }))).filter((x) => x.text && [...topicWords(x.q)].filter((w) => t.has(w)).length >= Math.min(2, t.size));
    for (const x of pairs) {
      if (extra.length >= 5 || normQ(x.q) === normQ(n.question)) continue;
      if (n.claims.some((c) => c.text === x.text)) continue;
      x.text = ownSiteAnswer(x.q, x.text, { subject: askAbout, bodies }); if (!x.text) continue;
      extra.push({ needId: `${n.needId}--q${extra.length + 1}`, question: asQuestion(x.q, casing), claims: [{ claimId: `site-${createHash("sha256").update(`${x.link}|${x.text}`).digest("hex").slice(0, 16)}`, text: x.text, link: x.link, readOn: day, source: new URL(x.link).hostname }] });
    }
    const used = new Set([...n.claims, ...extra.flatMap((e) => e.claims)].map((c) => c.text));
    for (const q of meta.get(n.needId)?.alsoAsked ?? []) {
      if (extra.length >= 5) break;
      const a = answersFromSite(q, site, 2).flatMap((c) => { const text = ownSiteAnswer(q, c.text, { subject: askAbout, bodies }); return text ? [{ ...c, text }] : []; }).filter((c) => !used.has(c.text)); if (!a.length) continue;
      for (const c of a) used.add(c.text);
      extra.push({ needId: `${n.needId}--q${extra.length + 1}`, question: asQuestion(q, casing), claims: a });
    }
    if (extra.length) { n.extraItems = extra; meta.get(n.needId).alsoAsked = (meta.get(n.needId).alsoAsked ?? []).filter((q) => !extra.some((x) => x.question === asQuestion(q, casing))); }
  }
  return finish({ needs, meta });
  function finish({ needs, meta }) {
  const existing = site.pages.map((p) => ({ id: p.url, url: p.url, claimIds: [], questions: [p.h1, p.title, ...p.qa.map((x) => x.q)].filter(Boolean) }));
  /* an answer taken from ONE existing page means that page already does the job: improve it (existing page first) */
  for (const n of needs) { const own = n.claims.filter((c) => !c.official), pages = new Set(own.map((c) => c.link)); if (pages.size === 1 && own.length === n.claims.length) { const e = existing.find((x) => x.url === [...pages][0]); if (e) e.claimIds.push(...own.map((c) => c.claimId)); } } // an official answer is no page of the client's
  /* 🔴 RR-367 R-C (found counting the pages: "OET for Radiographers in Australia" became a section of the doctors' page, "OET Speaking" of the speech therapists' guide): a page the plan settled is its own questions, answers and profession: one shared first question is no reason to fold it into another. An existing page of the client's is still improved, by its own row */
  const plan = planNewPages({ needs, existing });
  const rows = plan.map((p) => { const m = meta.get(p.needId) ?? {}; return { kind: p.kind, question: p.need?.title ?? needs.find((n) => n.needId === p.needId)?.title ?? p.question ?? p.need?.question ?? needs.find((n) => n.needId === p.needId)?.question, demand: m.demand, alsoAsked: m.alsoAsked ?? [], answers: m.answers ?? [],
    into: p.into ?? null, why: p.kind === "REFUSED" ? (p.reason?.startsWith("its answer is not sourced") ? "No answer to it was found on your pages yet — write the answer on your site (or tell Visibility where it is), then plan again." : p.reason) : p.kind === "SECTION" ? `Improve your existing page ${p.into}: add this question and its answer there — a second page would compete with it.` : "A new page: real demand, answered from your own pages, each answer with its source and date." }; });
  const news = plan.filter((p) => p.kind === "NEW").slice(0, max);
  const design = site.shell ? null : designFromSite(site); // RR-355: the site's own shell replaces the engine's header and footer
  /* key-fact cards: a price, or a number with its word, standing IN one of the page's own sourced answer sentences (never typed in) */
  const valueIn = (s) => (String(s).match(/(?:[$£€₹]|\b(?:USD|GBP|EUR|PKR|INR|AUD|CAD)\s?)\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?(?:\/|per)\s?(?:month|year|week))?/i) ?? String(s).match(/\b\d[\d,.–-]*\s?(?:%|[A-Za-z]+)/) ?? [])[0];
  /* RR-318 proof (the Ireland page showed "23 April" — Australia's date — as a key fact): a page about a country takes a key fact only from a
   * sentence that names that country; the official answers first */
  /* RR-333 (buyer walk: a card read "3 to"): a length of time is the whole span ("3 to 6 months") */
  const spanIn = (s) => (String(s).match(ANSWER_KINDS.duration) ?? [])[0];
  /* RR-354: a checked fact of the exam plan carries its own card — its score, fee or "not accepted", taken from its own text, with its country */
  const factIn = (c, where, kind = null) => { if (typeof c.card === "string" && c.card) return c.card; if (kind === "duration" && !c.official) { const s = String(c.text).split(/(?<=[.!?])\s+/).find((x) => (!where.length || countriesIn(x).some((w) => where.includes(w))) && spanIn(x)); if (s) return spanIn(s); }
    const r =c.official ? /the results it names with (\S+): ([^.]+)\.$/.exec(c.text) : null; if (r) return `${r[1]}: ${r[2]}`;
    /* RR-319 proof (8 of 13 drafts "no key-fact card"): an official answer's scores ("— Listening 350 · Reading 360 …"), its fee, or the
     * official page's own word that it is recognised there */
    if (c.official) { const m = / — ([^—]+)\.$/.exec(c.text); if (m && /\d|grade|Listening [ABC]/i.test(m[1])) return m[1].trim(); if (/is recognised or accepted there/.test(c.text)) return "recognised or accepted there"; } /* the card's words stand IN the sourced sentence */ const s = String(c.text).split(/(?<=[.!?])\s+/).find((x) => !where.length || countriesIn(x).some((w) => where.includes(w))); return s ? valueIn(s) : null; };
  /* RR-355: a page of several parts takes its cards from each part in order (the country's fee first), never a broken or doubled one */
  const cardKey = (v) => String(v ?? "").replace(/^[A-Za-z ]+ — /, "").trim().toLowerCase();
  const changedCards = {};
  /* 🔴 RR-389 PART 1 (the owner's research pages: 10 of 17 had no card, their sources state no figure): a page with no figure in any sourced
   * line takes its card from the words of one, verbatim — a number in words with its noun ("three stages"), a term the source puts in brackets
   * or quotes, or a named term ("OAI-SearchBot", "robots.txt"). Never typed in, never from a work note */
  const termIn = (s) => { const t = String(s); const m = /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?!of\b|or\b|and\b|to\b|the\b|more\b|less\b|ways?\b|times?\b)[a-z][a-z-]{2,}\b/i.exec(t) ?? /\(([^()]{3,40})\)/.exec(t) ?? /["“]([^"”]{3,40})["”]/.exec(t) ?? /\b[A-Z][A-Za-z0-9]*(?:-[A-Z][A-Za-z0-9]+)+\b|\b[a-z][a-z-]*\.txt\b/.exec(t) ?? /(?<=(?:^|[a-z,]) ?)(?:[A-Z][A-Za-z]* ){1,3}[A-Z][a-zA-Z]+\b/.exec(t.replace(/^[^:]{3,60}: /, "")) /* RR-390 B3: "AI Marketer", "Agent Analytics" at the start too */ /* a named term inside the sentence ("Google Business Profile") */; return m ? (m[1] ?? m[0]).trim() : null; };
  const wordCards = (claims) => claims.filter((c) => /^https?:/.test(c.link ?? "") && !c.gap && !holdsNote(c.text)).flatMap((c) => { const v = termIn(c.text); return v ? [{ claimId: c.claimId, text: c.text, value: v }] : []; }).slice(0, 1);
  const keyFacts = news.flatMap((p) => { const where = destinationsIn(p.need.question), kind = answerKindOf(p.need.question), parts = p.need.extraItems ? [p.need, ...p.need.extraItems] : [p.need];
    const numeric = keyFactsOf(p, parts, where, kind), words = wordCards(parts.flatMap((n) => n.claims)).map((k) => (p.need.extraItems ? { ...k, needId: p.needId } : k)); return numeric.length >= 2 ? numeric : [...numeric, ...words.filter((w) => !numeric.some((x) => x.claimId === w.claimId))].slice(0, 2) /* a word card stands by when a figure's card is refused at the page */; });
  function keyFactsOf(p, parts, where, kind) {
    return parts.flatMap((n) => n.claims).map((c) => { const short = typeof c.card === "string" ? c.card : c.card === null ? null : factIn(c, where, kind) /* a planned part's card is its own (null: none) */, value = short ? fitCard(short, c.text) : short; /* RR-363: R15: summary = fact */ const was = typeof c.card === "string" ? shortCard(c.text) : short; if (was && value && value !== was && String(value).length > String(was).length + 8 && summaryFault(was, c.text)) (changedCards[p.needId] ??= []).push({ card: was, became: value }); return { claimId: c.claimId, text: c.text, ...(p.need.extraItems ? { needId: p.needId } : {}), value }; }).filter((k) => k.value && !brokenCard(k.value)).filter((k, i, all) => all.findIndex((x) => cardKey(x.value) === cardKey(k.value)) === i) /* RR-333: one card per value ("60 minutes" twice) */.slice(0, p.need.extraItems ? 3 : 2); }
  /* RR-321 E3: a planned page links the pages its plan names (a university page its regulator pages; a regulator page "Where to take" and
   * the topic pages); E4: it shows when its sources were last checked */
  /* the proof: a preview of two pages linked pages outside the set ("links to no other page of the set") — a link goes to a page that is
   * built with it; with none, to the others built with it */
  const base = site.origin.replace(/\/$/, ""), built0 = new Map(news.map((x) => [x.need.title ?? x.need.question, x])); // RR-355: a page planned with its own title is linked by it
  const relatedFor = pagePlan?.some((p) => p.links?.length) ? (np) => { const l = (meta.get(np.needId)?.links ?? []).filter((t) => built0.has(t) && t !== (np.need.title ?? np.need.question)).map((t) => ({ href: `${base}${built0.get(t).path}`, label: t })); return l.length ? l : news.filter((x) => x.needId !== np.needId).slice(0, 8).map((x) => ({ href: `${base}${x.path}`, label: x.need.title ?? x.need.question })); } : null;
  /* RR-336 (beta-g decision, Gate C): the client's own pages on the same topic are related pages too — a draft links them beside the pages
   * built with it, so it can reach MIN_INTERNAL_LINKS */
  const siteRelated = siteRelatedPages(site);
  /* 🔴 RR-370 item 10: no link twice, by address or by name; no link to another profession's or another country's page; the page's own family first */
  /* 🔴 RR-378 item 6 (beta-g: /oet-for-nurses-from-iran linked "OET Pakistan 2026: Fees in PKR…"; "its own family, wherever" let a nurses' page of another country in): a link fits only when it names no other country and no other profession than the page's own */
  const fitsLink = (np, l) => { const t = built0.get(String(l.label ?? "")); return linkFitsPage(meta.get(np.needId) ?? {}, l.label, t ? meta.get(t.needId) ?? {} : null); };
  const nameOfLink = (l) => String(l.label ?? "").toLowerCase().replace(/\b20\d\d\b|:.*$/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const withSite = (np) => { const seen = new Set(), names = new Set(); return [...(relatedFor ? relatedFor(np) : news.filter((x) => x.needId !== np.needId).map((x) => ({ href: `${base}${x.path}`, label: x.need.title ?? x.need.question }))), ...siteRelated(np.need.title ?? np.need.question)].filter((l) => l.href && fitsLink(np, l) && !seen.has(l.href) && seen.add(l.href) && !names.has(nameOfLink(l)) && names.add(nameOfLink(l))).slice(0, 8); };
  let built = news.length ? buildNewPages({ plan: news, keyFacts, design, stamp: `Draft made by AlmiVisibility on ${String(on).slice(0, 10)} — not published`, on: String(on).slice(0, 10), site: site.origin, relatedFor: withSite }) : [];
  /* RR-363: a block links a page built with it, by its title */
  const hrefOf = (t) => (built0.has(t) ? `${base}${built0.get(t).path}` : null);
  built = built.map((b) => richPage(b, meta.get(b.needId), String(on).slice(0, 10), hrefOf));
  /* 🔴 RR-386 (Q&A LAW 5A.6; beta-g 7 Nov: "Last checked 2026-11-06" over facts checked 2026-10-31): the page says the OLDEST check date among the facts it shows */
  built = built.map((b) => { const lc0 = meta.get(b.needId)?.lastChecked, old = lc0 ? datesOf(b.html).oldest : null, lc = old && old < lc0 ? old : lc0; return lc ? { ...b, html: b.html.replace(/<\/h1>/, `</h1><p class="checked" data-last-checked="${lc}">Last checked ${lc}</p>`) } : b; });
  /* RR-308 D1 "Edit": a draft the client edited is judged AS EDITED — the five gates read the client's text, not the one Visibility wrote */
  built = built.map((b) => (typeof overrides[b.url] === "string" ? { ...b, html: overrides[b.url], title: /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(overrides[b.url])?.[1] ?? b.title } : b));
  /* RR-351 (owner, 31 Oct 2026): EVERY draft ends with the client's own offer button — a page planned from the list carries it already; a
   * page made from a search, or one the client edited without it, gets it before "Last updated" (the gates then read the page with it) */
  if (cta?.label && cta?.href) built = built.map((b) => (/data-cta>/.test(b.html) ? b : { ...b, html: withCta(b.html, cta) }));
  /* RR-355 Rule 1: in the site's own look (its header, footer and styles), read from the site */
  built = built.map((b) => ({ ...b, html: inSiteLook(b.html, site.shell ?? null) }));
  /* 🔴 RR-378 item 2: a page that needs more answers goes out noindex,follow (src/page/one-builder.mjs asPublished) until a build gives it enough */
  built = built.map((b) => (meta.get(b.needId)?.thin && typeof overrides[b.url] !== "string" && !b.html.includes(THIN_MARK) ? { ...b, html: b.html.replace(/<meta name="robots" content="noindex, nofollow">/, (m) => `${m}${THIN_MARK}`) } : b));
  built = uniqueDescriptions(built, { keep: (b) => typeof overrides[b.url] === "string" }); /* RR-374b: before the gates read them */
  const now = new Date(on).toISOString();
  /* RR-333 (buyer walk: ONE new article could never be published — "it links to no other page of the set" while it linked the buyer's own
   * Prices and Implants pages): the site's existing pages are link targets for the gates (their links IN to a new page come after publishing) */
  const siteLinkPages = site.pages.filter((p) => p.url).map((p) => ({ url: p.url, html: "" }));
  const cost ={ gate: GATES.D, pass: true, checks: [{ name: "made on this computer from what was already read — no paid request", result: "PASS" }] };
  const gated = built.length ? allGates(built.map((b) => gateInput(b)), { guidance: GUIDANCE, on: String(on).slice(0, 10), site: { robotsTxt: site.robotsTxt ?? null, sitemapUrls: site.sitemapUrls ?? null, extraPages: siteLinkPages }, cost }) : [];
  const drafts = built.map((b, i) => ({ url: b.url, title: b.title, html: b.html, pass: gated[i].pass, gates: Object.entries(gated[i].gates).map(([k, g]) => ({ gate: k, words: GATE_WORDS[g.gate] ?? g.gate, pass: g.pass, failing: (g.checks ?? []).filter((c) => c.result === "FAIL" && !AFTER_PUBLISHING.test(c.name)).map((c) => `${c.name}${c.reason ? ` — ${c.reason}` : ""}`), afterPublishing: (g.checks ?? []).filter((c) => c.result !== "PASS" && (AFTER_PUBLISHING.test(c.name) || c.result === "NOT MEASURED")).map((c) => c.name) })) }));
  drafts.forEach((d, i) => { const r = linksGate(d.html, d.url, built.filter((x) => x.url !== d.url).map((x) => x.url), siteRelated(built[i].title)); if (r.block) { const c = d.gates.find((g) => g.gate === "C"); if (c) { c.pass = false; c.failing.push(r.block); d.pass = false; } } d.warnings = r.warning ? [r.warning] : []; });
  /* 🔴 RR-390 B3 (owner: "a proper non-card form if the gate allows it; never invent"): a page none of whose sourced lines holds a figure or a
   * named term has nothing a key-fact card could show without inventing one. Its every answer already shows its source and checked date, so
   * the card check does not hold it back; the page says so in its warnings. A page that HAS a figure or term still needs its card */
  const NO_CARD = /^key facts shown as cards — /;
  drafts.forEach((d, i) => { const np = news[i]; if (!np) return; const claims = [np.need, ...(np.need.extraItems ?? [])].flatMap((n) => n.claims ?? []).filter((c) => /^https?:/.test(c.link ?? "") && !c.gap && !holdsNote(c.text)); const proposed = keyFacts.some((k) => claims.some((c) => c.claimId === k.claimId)); const c = d.gates.find((g) => g.gate === "C"); if (!c || proposed || !claims.length || !c.failing.some((f) => NO_CARD.test(f))) return; if (claims.some((x) => /\d/.test(x.text) || termIn(x.text))) return; c.failing = c.failing.filter((f) => !NO_CARD.test(f)); c.pass = !c.failing.length; d.pass = d.gates.every((g) => g.pass); d.warnings.push("No figure or named term stands in its sourced answers, so it has no key-fact card: each answer shows its source and checked date instead."); d.noCardForm = true; });
  /* 🔴 THE CHECKS (v3 §13 + RR-355, with the owner's rulings R3 and R7): a page is ✅ only when every one passes; else ⚠️ names what is missing.
   *   good to read (RR-355 Rule 2, its fixed minimums removed by R7) · looks like your site (Rule 1) · INTENT COMPLETENESS (the coverage list
   *   that applies to this intent — its standard questions, what the top results cover, the second-search questions — no filler) ·
   *   FACT INTEGRITY (every fee, date, score and rule with its source and FRESH: G14) · DUPLICATION (G15: overlap above 40% → a meaning review) */
  const dup = duplicationReview(drafts.map((d, i) => ({ url: d.url, title: d.title, intent: d.title, text: (/<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(d.html)?.[1] ?? d.html).replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, " "), facts: (meta.get(built[i].needId)?.answers ?? []).map((c) => c.claimId), identity: (() => { const m = meta.get(built[i].needId); return m?.kind === KIND.destination || m?.kind === KIND.origin ? `${m.profession}|${m.country}` : null; })() })));
  drafts.forEach((d, i) => {
    const m = meta.get(built[i].needId) ?? {}, topic = m.topic ?? pageTopicOf({ title: d.title, kind: m.kind ?? null, people: PEOPLE_WORD });
    const q = goodToRead(d.html, topic), missing = m.category === "exam" ? partsMissing(d.html, m.kind, { localCurrency: m.localCurrency, asked: m.asked ?? [], questionsWanted: m.questionsWanted === true, leftOff: m.leftOff ?? [] }) : [];
    const text = (/<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(d.html)?.[1] ?? d.html).replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, " ");
    /* intent completeness: the standard questions still open, and every coverage topic / second-search question the page does not cover */
    const open = (m.open ?? []).filter((x) => !missing.some((y) => x.endsWith(y)));
    /* 🔴 RR-359 (owner's first real run: menus, comments, forms, ads, brand claims, code and past years in "Not covered yet"): the coverage
     * list and the second-search questions cleaned and merged again here (a list kept by an earlier run included), "covered" judged by
     * meaning, and the ⚠️ names at most the few real subtopics still missing, in plain words */
    /* RR-360 D · a page outside an exam plan: its coverage by the same order of routes (saved · your AI in your browser · your paid service) */
    { const cv = coverageFor?.(d.title); if (cv) { m.coverage = cv.coverage ?? []; m.second = cv.second ?? []; } }
    const words = { title: d.title, now, names: WORLD_COUNTRIES, max: 8, subject, intent: m.category /* RR-362 item 15 */ };
    const coverage = recleanCoverage([...(m.coverage ?? []), ...(m.second ?? []).map((x) => ({ topic: x.question ?? x, urls: [], paa: /people also ask/i.test(x.why ?? "") }))], words).map((c) => c.topic).filter((c) => m.category !== "exam" || !suggestionWhy(c, { subject: askAbout, place: m.kind === KIND.topic ? null : m.country ?? null })); /* RR-366 X3 */
    const uncovered = coverage.filter((c) => !coversByMeaning(text, c, { title: d.title }));
    /* 🔴 RR-362 items 13 + 15 (owner's run: 122 pages ⚠️ only because the day's search cap was reached): only a missing CORE question blocks ✅. What the top results cover is a suggestion to add; a page not read yet is checked on a later day */
    const incomplete = [...(missing.length ? [`Missing: ${missing.join("; ")}.`] : []), ...(open.length ? [`Open questions: ${open.join("; ")}.`] : [])];
    if (m.leftQuestions?.length) d.leftQuestions = m.leftQuestions; d.kind = m.kind ?? null; d.notInGoogleYet = d.html.includes(THIN_MARK); /* RR-378 item 2 */ d.type = m.category ? TYPE_OF_KIND[m.kind] ?? null : null; d.suggestions = uncovered.slice(0, 5); d.checkLater = m.route === "none" || Boolean(m.serpWhy);
    /* fact integrity: a fact past its freshness window is never shown as current — the page is "review needed" */
    const fr = freshness(m.answers ?? [], now);
    const stale = [...(fr.expired.length ? [`Review needed — ${fr.expired.length} fact${fr.expired.length === 1 ? " is" : "s are"} past its recheck date: ${fr.expired.slice(0, 3).map((x) => `"${x.text}" (checked ${x.on})`).join("; ")}.`] : []), ...(reviewFor?.(m) ?? []) /* RR-360 F: an official fee, date, score or rule AlmiSEO Data found changed */];
    const dr = dup.get(d.url) ?? { verdict: "distinct" };
    /* 🔴 RR-363 · R15's checks read the page itself: every card keeps its fact; every answer fits its question. And the year the top pages put in their title, when they do */
    const seen = readPage(d.html), byNeed = new Map(keyFacts.filter((k) => !k.needId || k.needId === built[i].needId).map((k) => [String(k.value), k.text]));
    const cardFaults = seen.cards.flatMap((c) => { const why = cardFaultOf(c.value, byNeed.get(c.value), [...byNeed.values()]); return why ? [`The card "${c.value}" changes the fact: ${why}.`] : []; });
    const unfit = seen.items.filter((it) => !BUILT_FOR_THE_PAGE.test(/--([a-z-]+\d*)$/.exec(it.id)?.[1] ?? "")).flatMap((it) => it.answers.flatMap((a) => { const why = answerFitWhy(it.question, a, { subject: askAbout, bodies, loose: !/--(?:questions|topic|main)\d*$/.test(it.id) }) ?? partFitWhy(/--([a-z]+)\d*$/.exec(it.id)?.[1], a); return why ? [`"${it.question}" is not answered by "${a.slice(0, 70)}": ${why}.`] : []; }));
    if (m.blueprint?.year && !/\b20\d\d\b/.test(d.title)) { const y = String(on).slice(0, 4); d.html = d.html.replace(/(<title\b[^>]*>)([\s\S]*?)(<\/title>)/i, `$1$2 ${y}$3`).replace(/(<h1\b[^>]*>)([\s\S]*?)(<\/h1>)/i, `$1$2 ${y}$3`); }
    const compared = blocksCompared(m.blueprint, blocksOfHtml(d.html));
    /* 🔴 RR-389 PART 1.3 (owner's "SEO Checker": "'$30' stands with no verified fact" — $30/month is the product's OWN price on its own site): a number the product's own live pages say, read in this run, is its own product text (Q&A LAW 5A.5), not an orphan */
    const ownSiteLines = (site.pages ?? []).flatMap((p) => [...(p.facts ?? []), ...(p.qa ?? []).map((x) => x.a)].filter(Boolean).map((t) => ({ text: String(t), link: p.url })));
    const orphans = numbersWithoutFact(d.html, [...ownSiteLines, ...(m.answers ?? []), ...(m.content ? [{ text: JSON.stringify({ a: m.content.tabs, b: m.content.stepsBy, c: m.content.tips, d: m.content.foldouts, e: m.content.table, f: m.content.answer }), link: "https://sourced.inside/" }] : [])]);
    d.truth = { cards: changedCards[built[i].needId] ?? [], removed: m.fit?.removed ?? [], dropped: m.fit?.dropped ?? [], droppedWhy: m.fit?.droppedWhy ?? [], numbersWithoutFact: orphans }; d.blocks = { ...compared, blueprint: m.blueprint ?? null, unreadTops: m.unreadTops ?? 0 };
    d.ledger = m.ledger ?? null; d.open = m.open ?? []; if (m.improve) d.improve = m.improve;
    d.recipe = { coverage, covered: coverage.filter((c) => !uncovered.includes(c)), uncovered, freshness: fr, duplication: dr };
    const push = (gate, words, failing) => { d.gates.push({ gate, words, pass: !failing.length, failing, afterPublishing: [] }); if (failing.length) d.pass = false; };
    push(QUALITY_GATE, "good to read", q.problems.map((x) => x.line));
    const look = looksLikeSite(d.html, { target }); push(LOOK_GATE, "looks like your site", look.pass ? [] : [site.lookWhy ? `${look.why} Why: ${site.lookWhy}` /* RR-358: the reason, plainly */ : look.why]);
    push("H", "answers its core questions", incomplete);
    push("I", "every fact sourced and fresh", stale);
    push("K", "short forms keep the fact", cardFaults);
    /* 🔴 RR-370 B: judged by meaning before it is ready. No AI connected: not held back, and the file says "not judged" */
    push("Q", "each answer judged to fit its question", [...(m.fitCheck?.unjudged ? [`${m.fitCheck.unjudged} answer${m.fitCheck.unjudged === 1 ? " is" : "s are"} still being checked by your AI.`] : []), ...(m.fitCheck?.no ? [`${m.fitCheck.no} answer${m.fitCheck.no === 1 ? " does" : "s do"} not fit its question.`] : [])]);
    push("P", "no page speaks as \"I\"", seen.items.flatMap((it) => it.answers.filter((a) => firstPersonIn(a)).map((a) => `"${a.slice(0, 70)}" speaks as "I".`)));
    push("L", "each answer fits its question", unfit);
    push("M", "every number has a verified fact", orphans.map((n) => `"${n}" stands on this page with no verified fact behind it.`)); /* RR-366 Part 6 F */
    push("R", "the rules for every page written here", ruleFaults({ title: d.title, html: `${/<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(d.html)?.[1] ?? d.html}${(d.html.match(/<script[^>]*ld\+json[^>]*>[\s\S]*?<\/script>/gi) ?? []).join("")}` }).map((f) => f.why)); /* RR-493 */
    push("J", "not a duplicate", dr.verdict === "duplicate" ? [`A duplicate: ${dr.why} — its questions belong inside that page.`] : []);
  });
  /* 🔴 Q&A LAW 5B (RR-378b/c, every client): THE PUBLISH GATE. Each page as it goes live is read against sections 4, 5 and 5A (desktop/page-law.mjs); a page with any fault is not ready, and publishing builds the pages again, so it is refused there too */
  { const key = (u) => { try { const x = new URL(u); return `${x.origin}${x.pathname.replace(/\/+$/, "")}`; } catch { return null; } }, live = drafts.map((d) => ({ url: d.url, html: asPublished(String(d.html).replace(THIN_MARK, ""), d.url) }));
    const known = new Set([...live.map((p) => p.url), ...(site.pages ?? []).map((p) => p.url), ...(site.sitemapUrls ?? []), ...live.flatMap((p) => [...(/<nav class="av-bar"[\s\S]*?<\/nav>/.exec(p.html)?.[0] ?? "").matchAll(/href="([^"#]+)"/g)].map((m) => m[1]))].map(key).filter(Boolean)), set = setFaults(live);
    drafts.forEach((d, i) => { const f = [...pageFaults(live[i].html, { url: d.url, known }), ...(set.get(d.url) ?? [])]; d.gates.push({ gate: "Z", words: "what a customer may see (the Q&A law)", pass: !f.length, failing: f, afterPublishing: [] }); if (f.length) d.pass = false; }); }
  /* RR-493 PSEO-03 · the versions of one page in several languages name each other */
  linkLanguages(drafts, (url) => { const b = built.find((x) => x.url === url); return b ? meta.get(b.needId) ?? null : null; });
  for (const d of drafts) d.readyAsDraft = d.gates.every((g) => g.pass || g.failing.length === 0);
  /* RR-492 PSEO-02: each new page's own share of text, shown on its row; main.mjs holds back a copy that is not on the site yet (a page already there is never touched) */
  { const fresh = drafts.filter((d) => !d.improve), own = ownShare(fresh); fresh.forEach((d, i) => { d.own = { percent: own[i].percent, like: own[i].like, ok: own[i].ok, line: ownLine(own[i]) }; }); }
  /* RR-493: of pages that say nearly the same, one is for Google; the others stay for visitors (noindex, follow) and name it. Never removed */
  { const ready = drafts.filter((d) => !d.improve && d.readyAsDraft && !d.html.includes(THIN_MARK)), rank = (d) => { const i = CF_PROFESSIONS.indexOf(professionIn(d.title ?? "")); return i < 0 ? 99 : i; }, copies = nearCopies(ready.map((d) => ({ url: d.url, html: d.html, rank: rank(d) })));
    for (const d of ready) { const c = copies.get(d.url); if (!c) continue; d.html = d.html.replace('<meta name="robots" content="noindex, nofollow">', (m) => `${m}${THIN_MARK}${COPY_MARK}`); if (!d.html.includes(COPY_MARK)) continue; d.notInGoogleYet = true; d.nearCopy = { ...c, title: drafts.find((x) => x.url === c.like)?.title ?? c.like }; } }
  /* RR-356 PART B: a planned page the client already has is IMPROVED, never made twice — its row says so, with the existing page */
  /* 🔴 RR-358 (owner's real run: the 11 profession guides showed as NEW pages AND as "improved instead of made twice"; 24 new drafts linked
   * to /oet-for-doctors etc. — addresses that would never exist): a topic decided IMPROVE is the client's EXISTING page — its draft takes
   * that page's address, and every link in the set points there. It is never published as a page of its own (publishOne refuses it). */
  const moved = new Map(drafts.filter((d) => d.improve?.url && d.improve.url !== d.url).map((d) => [d.url, d.improve.url]));
  if (moved.size) for (const d of drafts) {
    for (const [from, to] of moved) { let path = null; try { path = new URL(from).pathname; } catch {} for (const a of ["href", "content"]) { d.html = d.html.split(`${a}="${from}"`).join(`${a}="${to}"`); if (path && path !== "/") d.html = d.html.split(`${a}="${path}"`).join(`${a}="${to}"`); } }
    if (moved.has(d.url)) { d.madeAt = d.url; d.url = moved.get(d.url); }
  }
  for (const r of rows) { const d = drafts.find((x) => x.title === r.question); if (d?.improve) { r.kind = "IMPROVE"; r.into = d.improve.url; r.why = `Improve your existing page ${d.improve.url} — Visibility gives the content it lacks (or adds it through your site's connection).`; } }
  return { plan: rows, drafts, design: site.shell ? "your site's own look — its header, footer and styles" : design ? "your site's own look" : "a plain look (your site's colours and menu could not all be read)", madeOn: now, notEnough: drafts.length ? [] : ["No new page is needed from what is known today — the plan below says which existing pages to improve, and what answers are missing."] };
  }
}

/*
 * 🔴 RR-322 B6 + B7 + C3 · A PLANNED PAGE'S RICH CONTENT, put into its draft: the 40–60-word answer with a number at the VERY top (right
 * under its title — "44% of ChatGPT's citations come from a page's first 30%"), a real table of its key numbers, then steps, a checklist,
 * one tip, "last updated", the client's own practice test as the call to action; a schema for its type (an Article, or a WebPage about
 * the organisation — FAQPage stays for understanding only); a page in another language says so (lang, direction).
 */
const escH = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** RR-351 · the offer button's row (the same markup richPage writes) */
export const ctaRow = (cta) => `<p class="cta-row" data-cta><a class="cta" href="${escH(cta.href)}">${escH(cta.label)}</a></p>`;
/** a page without the button gets it: before "Last updated", else before </main> or </body>, else at the end */
export function withCta(html, cta) {
  const row = ctaRow(cta), h = String(html ?? "");
  if (/<p class="updated"/.test(h)) return h.replace(/<p class="updated"/, `${row}<p class="updated"`);
  if (/<\/main>/.test(h)) return h.replace(/<\/main>/, `${row}</main>`);
  if (/<\/body>/.test(h)) return h.replace(/<\/body>/, `${row}</body>`);
  return `${h}${row}`;
}
/*
 * 🔴 RR-355 Rule 1 · THE PAGE IN THE SITE'S OWN LOOK: the engine's page content (its <main>) inside the site's own shell — its stylesheets,
 * its header and its footer, read from the site (desktop/site-read.mjs shellOf). The engine's own colours and fonts are dropped: the content
 * takes the site's. A small layout style for the content travels INSIDE <main> (so a theme or a site layout that takes only the content keeps
 * it), scoped to .av-page, with no colour or font of its own. The call-to-action button takes the classes of the site's own button.
 */
export const CONTENT_CSS = ".av-page{max-width:860px;margin:0 auto;padding:24px 16px 56px;line-height:1.6}.av-page h1{font-size:2rem;line-height:1.2;margin:8px 0 12px;font-weight:700}.av-page h2{font-size:1.4rem;margin:32px 0 12px;font-weight:700}.av-page h3{font-size:1.1rem;margin:20px 0 8px;font-weight:600}.av-page p{margin:10px 0}.av-page ul,.av-page ol{padding-left:1.4em}.av-page .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;list-style:none;padding:0;margin:0}.av-page .card{border:1px solid rgba(127,127,127,.3);border-radius:12px;padding:14px}.av-page .card .k{display:block;font-size:.85rem;opacity:.8}.av-page .card .v{display:block;font-size:1.15rem;font-weight:700;margin:4px 0 6px}.av-page .src,.av-page .checked,.av-page .also,.av-page .citation{font-size:.85rem;opacity:.8}.av-page details{border:1px solid rgba(127,127,127,.3);border-radius:12px;margin:0 0 10px;padding:0 14px}.av-page summary{cursor:pointer;padding:12px 0;font-weight:600}.av-page table{width:100%;border-collapse:collapse;margin:12px 0}.av-page th,.av-page td{border:1px solid rgba(127,127,127,.3);padding:8px;text-align:left;vertical-align:top}.av-page .cta-row{margin:24px 0}.av-page a.cta:not([class*=' ']){display:inline-block;padding:10px 22px;border-radius:9999px;border:2px solid currentColor;font-weight:600;text-decoration:none}.av-page .stamp{font-size:.8rem;opacity:.75}";
const tagWith = (part, attr) => String(part).replace(/^<(header|footer|nav)\b/i, (m) => `${m} ${attr}`);
/** the class list of the site's own main button (a link in its header styled as a button), or null */
const siteButtonClass = (header) => [...String(header ?? "").matchAll(/<a\b[^>]*class="([^"]*)"[^>]*>/gi)].map((m) => m[1]).reverse().find((c) => /\b(?:bg-|btn|button|cta|wp-element-button)/i.test(c)) ?? null;
export function inSiteLook(html, shell) {
  const h = String(html ?? "");
  if (!shell || /data-site-shell/.test(h)) return h;
  const head = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(h)?.[1] ?? "";
  const keep = [...head.matchAll(/<meta\b[^>]*>|<title\b[\s\S]*?<\/title>|<link\b[^>]*rel="canonical"[^>]*>|<script type="application\/ld\+json">[\s\S]*?<\/script>/gi)].map((m) => m[0]).join("");
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(h)?.[1] ?? h;
  const btn = siteButtonClass(shell.header);
  const content = btn ? main.replace(/<a class="cta"/g, `<a class="cta ${btn.replace(/"/g, "")}"`) : main;
  const stamps = [...h.matchAll(/<p class="stamp">[\s\S]*?<\/p>/gi)].map((m) => m[0]);
  const lang = /<html lang="([^"]*)"/.exec(h)?.[1] ?? shell.lang ?? "en", dir = /<html[^>]*\sdir="(rtl)"/.exec(h)?.[1];
  return `<!doctype html>\n<html lang="${lang}"${dir ? ` dir="${dir}"` : ""}${shell.htmlClass ? ` class="${shell.htmlClass}"` : ""}><head>${keep}<meta name="av-site-style" data-site-style content="${escH(shell.from)}">${shell.head}</head><body${shell.bodyClass ? ` class="${shell.bodyClass}"` : ""}>\n${stamps[0] ?? ""}${tagWith(shell.header, "data-site-shell")}\n<main class="av-page"><style data-av-content>${CONTENT_CSS}</style>${content}</main>\n${tagWith(shell.footer, "data-site-shell")}\n</body></html>\n`;
}
const RTL = new Set(["ar", "ur"]);
/* 🔴 RR-363 · THE BLOCKS (R15), no script needed: a page may go on any site. Each line with its source and day */
const BLOCK_CSS = ".av-bar{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:.9rem;margin:0 0 14px}.av-choose details{display:inline-block;margin:0 10px 10px 0;vertical-align:top}.av-choose summary{cursor:pointer;font-weight:600;padding:8px 14px;border:1px solid rgba(127,127,127,.4);border-radius:10px}.av-choose ul{columns:2;margin:8px 0;max-width:560px}.av-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}.av-tabs input{position:absolute;opacity:0}.av-tabs label{order:1;padding:8px 14px;border:1px solid rgba(127,127,127,.4);border-radius:10px 10px 0 0;cursor:pointer}.av-tabs input:checked+label{font-weight:700;border-bottom-width:3px}.av-tabs .panel{order:2;width:100%;display:none}.av-tabs input:checked+label+.panel{display:block}";
const srcLine = (x) => (x.link ? ` <span class="citation">— <a href="${escH(x.link)}" rel="nofollow noopener">source</a>${x.on ? `, read ${escH(x.on)}` : ""}</span>` : "");
export function blocksHtml(c, hrefOf = () => null) {
  const go = (title, text = title) => { const h = hrefOf(title); return h ? `<a href="${escH(h)}">${escH(text)}</a>` : null; };
  const bar = (c.bar ?? []).map((t) => go(t)).filter(Boolean), choose = (c.chooser?.groups ?? []).map((g) => ({ label: g.label, links: g.links.map((l) => go(l.title, l.text)).filter(Boolean) })).filter((g) => g.links.length), finder = c.chooser?.finder;
  const top = bar.length >= 2 ? `<nav class="av-bar" data-topic-bar aria-label="Topics">${bar.join("")}</nav>` : "";
  const chooser = choose.length || finder ? `<section class="av-choose" data-chooser><h2>Find your page</h2>${choose.map((g) => `<details><summary>${escH(g.label)}</summary><ul>${g.links.map((l) => `<li>${l}</li>`).join("")}</ul></details>`).join("")}${finder ? `<p><a href="${escH(finder.href)}" rel="nofollow noopener" data-finder>${escH(finder.label)}</a></p>` : ""}</section>` : "";
  const tabs = c.tabs?.length ? `<section data-tabs><h2>Paper or computer</h2><div class="av-tabs">${c.tabs.map((t, i) => `<input type="radio" name="av-tab" id="av-tab${i}"${i ? "" : " checked"}><label for="av-tab${i}">${escH(t.label)}</label><div class="panel"><table><thead><tr><th>What</th><th>${escH(t.label)}</th></tr></thead><tbody>${t.rows.map((r) => `<tr><td>${escH(r.what)}</td><td>${escH(r.text)}${srcLine(r)}</td></tr>`).join("")}</tbody></table></div>`).join("")}</div></section>` : "";
  const steps = c.stepsBy?.length ? `<section data-steps><h2>How to do it, step by step</h2>${c.stepsBy.map((s) => `<h3>${escH(s.label)}</h3><ol>${s.steps.map((x) => `<li>${escH(x.text)}${srcLine(x)}</li>`).join("")}</ol>`).join("")}</section>` : "";
  const tips = c.tips?.length ? `<section data-tips><h2>Practical tips</h2><ul>${c.tips.map((x) => `<li>${escH(x.text)}${srcLine(x)}</li>`).join("")}</ul></section>` : "";
  const hub = (c.hub ?? []).map((h) => ({ a: go(h.title), line: h.line })).filter((h) => h.a), hubs = hub.length ? `<section data-hub><h2>Go deeper</h2>${hub.map((h) => `<h3>${h.a}</h3>${h.line ? `<p>${escH(h.line)}</p>` : ""}`).join("")}</section>` : "";
  const folds = c.foldouts?.length ? `<section data-foldouts><h2>Country by country</h2>${c.foldouts.map((f) => `<details data-foldout><summary>${escH(f.label)}</summary><ul>${f.lines.map((x) => `<li>${escH(x.text)}${srcLine(x)}</li>`).join("")}</ul>${go(f.title) ? `<p>${go(f.title, `All about ${f.label}`)}</p>` : ""}</details>`).join("")}</section>` : "";
  const official = c.official ? `<p class="cta-row" data-official><a href="${escH(c.official.href)}" rel="nofollow noopener">${escH(c.official.label)}</a></p>` : "";
  return { top, middle: [chooser, tabs, steps, tips, folds, hubs].join(""), official, css: top || chooser || tabs ? `<style data-av-blocks>${BLOCK_CSS}</style>` : "" };
}
export function richPage(b, m, on, hrefOf = () => null) {
  const c = m?.content; if (!c) return b;
  const B = blocksHtml(c, hrefOf);
  const table = c.table?.length > 1 ? `<table class="key" data-key-table><thead><tr>${c.table[0].map((h) => `<th>${escH(h)}</th>`).join("")}</tr></thead><tbody>${c.table.slice(1).map((r) => `<tr>${r.map((x) => `<td>${escH(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : "";
  /* the proof found 20 of 25 drafts "no direct answer near the top": the answer under the title carried no source, so the gate read past it.
   * The answer now cites the page's first sourced, dated claim — its source and date shown beside it, as every claim on the page */
  const src = (m.answers ?? []).find((x) => x.claimId && x.link && /^\d{4}-\d{2}-\d{2}$/.test(x.readOn ?? ""));
  const top = `${B.css}${c.answer ? `<p class="answer" data-answer${src ? ` data-claim-id="${escH(src.claimId)}"` : ""}>${escH(c.answer)}</p>${src ? `<p class="citation">Source: <a href="${escH(src.link)}" rel="nofollow noopener">${escH(src.source ?? src.body ?? "its official page")}</a> — read ${escH(src.readOn)}</p>` : ""}` : ""}${table}`;
  const list = (h, xs, tag = "ul") => (xs?.length ? `<section data-${h.toLowerCase().replace(/\W+/g, "-")}><h2>${escH(h)}</h2><${tag}>${xs.map((x) => `<li>${escH(x)}</li>`).join("")}</${tag}></section>` : "");
  /* RR-323 · the ORIGINAL practice sample (only one that passed its check), its label first — never presented as an official paper */
  const s = m.sample, sampleHtml = s ? `<section class="sample" data-sample><h2>${escH(s.title ?? "Practice sample")}</h2><p class="label" data-sample-label><strong>${escH(s.label)}</strong></p>${s.task ? `<p data-task>${escH(s.task)}</p>` : ""}${s.caseNotes?.length ? `<h3>Case notes</h3><ul data-case-notes>${s.caseNotes.map((x) => `<li>${escH(x)}</li>`).join("")}</ul>` : ""}${s.letter ? `<h3>A model letter</h3><div data-letter>${String(s.letter).split(/\n+/).map((x) => `<p>${escH(x)}</p>`).join("")}</div>` : ""}${s.card ? `<h3>The role-play card</h3><p data-card><strong>${escH(s.card.setting)}</strong>${s.card.role ? ` — ${escH(s.card.role)}` : ""}</p><ol>${(s.card.tasks ?? []).map((x) => `<li>${escH(x)}</li>`).join("")}</ol>` : ""}${s.script ? `<h3>The script (read it aloud, or ask a friend to)</h3><div data-script>${String(s.script).split(/\n+/).map((x) => `<p>${escH(x)}</p>`).join("")}</div>` : ""}${s.text ? `<h3>The text</h3><div data-text>${String(s.text).split(/\n+/).map((x) => `<p>${escH(x)}</p>`).join("")}</div>` : ""}${s.questions?.length ? `<h3>Questions</h3><ol data-questions>${s.questions.map((q) => `<li>${escH(q.q)}${q.options?.length ? `<ul>${q.options.map((o) => `<li>${escH(o)}</li>`).join("")}</ul>` : ""}</li>`).join("")}</ol><details><summary>The answers</summary><ol>${s.questions.map((q) => `<li>${escH(q.answer)}</li>`).join("")}</ol></details>` : ""}</section>` : "";
  /* RR-328 · a part of its own (re-marking on the results page; each of a country page's five parts): every line with its source and date */
  const secHtml = (c.sections ?? []).filter((s) => s.lines?.length).map((s) => `<section data-part="${escH(String(s.heading).toLowerCase().replace(/[^a-z0-9]+/g, "-"))}"><h2>${escH(s.heading)}</h2><ul>${s.lines.map((l) => `<li>${escH(l.text)}${l.note ? ` <em>(${escH(l.note)})</em>` : ""}${l.link ? ` <span class="citation">— <a href="${escH(l.link)}" rel="nofollow noopener">source</a>${l.on ? `, read ${escH(l.on)}` : ""}</span>` : ""}</li>`).join("")}</ul></section>`).join("");
  const lower = [B.middle, secHtml, sampleHtml, list("What to know", c.points), list("Steps", c.steps, "ol"), list("Checklist", c.checklist), c.tip ? `<section data-tip><h2>One useful tip</h2><p>${escH(c.tip)}</p></section>` : "", c.cta ? ctaRow(c.cta) : "", B.official, `<p class="updated" data-last-updated="${escH(c.lastUpdated ?? on)}">Last updated ${escH(c.lastUpdated ?? on)}</p>`].join("");
  const type = { subtest: "Article", topic: "Article", language: "Article", practice: "LearningResource" }[m.kind] ?? "WebPage";
  const ld = JSON.stringify({ "@context": "https://schema.org", "@type": type, headline: b.title, dateModified: c.lastUpdated ?? on, ...(m.about ? { about: { "@type": m.kind === "university" ? "CollegeOrUniversity" : "Organization", name: m.about } } : {}), ...(c.lang ? { inLanguage: c.lang } : {}) });
  let html = b.html.replace(/<h1\b/, `${B.top}$&`).replace(/<\/h1>/, `</h1>${top}`).replace(/<\/main>|<\/body>/, (x) => `${lower}${x}`).replace(/<\/head>/, `<script type="application/ld+json">${ld}</script></head>`);
  if (c.lang) html = html.replace(/<html lang="[^"]*"/, `<html lang="${c.lang}"${RTL.has(c.lang) ? ' dir="rtl"' : ""}`);
  return { ...b, html };
}

/** SOCIAL POSTS for a draft: written from its sourced answers only (the engine's own rule). */
export function socialFor(draft, planRow) {
  if (!draft || !planRow) return { posts: [], refused: [{ why: "no article yet" }] };
  return postsForArticle({ url: draft.url, question: planRow.question, items: [{ claims: planRow.answers.map((a) => ({ ...a })) }] });
}

/** The MONTHLY REPORT, the engine's own: what was made, the search data, the YouTube part — bad news first. */
export function monthReport({ product, month, drafts = [], articles = [], kinds = null, searchRecord = null, searchLive = null /* RR-382 item 1c: the live connection first, the export file as fallback */, youtube = null }) {
  /* RR-381: the day's articles (articles.json) of this month are listed; before, the list was always empty (SEO map row 16) */
  return monthlyReport({ product, month, made: { pages: drafts.map((d) => ({ url: d.url, title: d.title })), articles: articles.filter((a) => String(a.day ?? "").startsWith(month)).map((a) => ({ url: a.url, question: a.title ?? a.question ?? a.url, day: a.day })) }, search: searchLive ?? searchFromExport(searchRecord), youtube, kinds });
}
