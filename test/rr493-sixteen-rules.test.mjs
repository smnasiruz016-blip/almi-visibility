/**
 * RR-493 · THE 16 RULES FOR EVERYTHING THIS APP WRITES (Section C of the capability list). One test a rule: a page or a setting that breaks the rule
 * is stopped (or the right advice is given), and a good one passes. Local only: made-up pages, no network, no key.
 */
import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { pageFaults, setFaults } from "../desktop/page-rules.mjs";
import { destOf } from "../desktop/article-dest.mjs";
import { calendarOf, topicMap } from "../desktop/plan-job.mjs";
import { offTopic, topicOf } from "../desktop/page-quality.mjs";
import { oldestLastChecked } from "../desktop/publish.mjs";
import { productFeed } from "../desktop/site-tools.mjs";
import { labelImage, labelOf, SOURCE_TYPES } from "../desktop/image-label.mjs";
import { linkLanguages } from "../desktop/language-pages.mjs";
import { engineAdvice, ENGINE_ADVICE, ENGINES } from "../desktop/ai-visibility.mjs";
import { pruneAdvice } from "../desktop/search-more.mjs";

const read = (f) => readFileSync(new URL(`../desktop/${f}`, import.meta.url), "utf8"), rules = (p, o) => pageFaults(p, o).map((f) => f.rule);
const good = { title: "Bread course in Leeds", html: '<h1>Bread course in Leeds</h1><p>The course costs 40 pounds and lasts 3 hours.</p><p>You bake two loaves and take them home.</p>', author: "Ada Right" };
const ctx = { facts: "The course costs 40 pounds and lasts 3 hours.", site: "https://right.example/", opens: new Set(["https://right.example/book"]) };

test("0 · a good page breaks none of the counted rules", () => assert.deepEqual(rules(good, ctx), []));
test("1 · DRAFT AND APPROVAL FIRST: with nothing chosen an article waits for the client; only the client's own choice publishes by itself", () => {
  assert.equal(destOf(undefined, undefined), "site-approve"); assert.equal(destOf({ go: "nonsense" }, undefined), "site-approve"); assert.equal(destOf(undefined, "AUTO_AFTER_GATES"), "site-auto");
  const main = read("main.mjs"); for (const m of main.matchAll(/publishMode\?\.mode(?=[^\n]{0,3}=== PUBLISH_MODE\.AUTO)/g)) assert.ok(m, "asked for by name"); assert.doesNotMatch(main, /publishMode\?\.mode \?\? PUBLISH_MODE\.AUTO/, "publishing by itself is never the default");
});
test("2 · A NUMBER NO SOURCE GIVEN HOLDS is named", () => assert.deepEqual(rules({ ...good, html: good.html.replace("40 pounds", "45 pounds") }, ctx), [2]));
test("3 · MANY PAGES FROM ONE TEMPLATE: a page with only its place changed is stopped; pages with their own facts pass", () => {
  const p = (town, f) => ({ title: town, fields: f, html: `<p>Bread course in ${town}. ${f.join(". ")}.</p>` });
  assert.equal(setFaults([p("Leeds", []), p("York", []), p("Hull", [])]).size, 3); assert.equal(setFaults([p("Leeds", ["12 High Street", "Monday evenings", "parking behind the mill"]), p("York", ["3 Castle Row", "Saturday mornings", "next to the station"])]).size, 0);
});
test("4 · INSIDE THE SITE'S SUBJECT, and never more than the site can carry: a line about another profession is refused; a plan holds at most five a week", () => {
  const t = topicOf({ title: "OET for nurses", kind: "profession", profession: "nursing", people: { nursing: "nurses", dentistry: "dentists" } }); assert.ok(offTopic("Dentists need a B in each part.", t)); assert.equal(offTopic("Nurses need a B in each part.", t), null);
  const words = Array.from({ length: 60 }, (_, i) => ({ text: `bread ${["oven", "yeast", "flour", "crust", "starter", "knife"][i % 6]} ${["guide", "price", "types", "care", "recipe", "shop", "list", "size", "tips", "test"][i % 10]}`, monthly: 900 - i })), cal = calendarOf(topicMap(words, "bread"), { start: "2026-12-21", perWeek: 5 });
  const weeks = new Map(); for (const c of cal) { const w = Math.floor((Date.parse(c.on ?? c.date ?? c.day) - Date.parse("2026-12-21")) / (7 * 864e5)); weeks.set(w, (weeks.get(w) ?? 0) + 1); } assert.ok(cal.length > 0 && Math.max(...weeks.values()) <= 5); assert.match(read("plan-job.mjs"), /Math\.max\(1, Math\.min\(5, Number\(input\.perWeek\)/);
});
test("5 · NO WORD TARGET: no writer is told how long a page or an article must be", () => {
  const target = /\b(?:write|of|at least|about|around|minimum|between)\s+(?:\d{3,4}|\d,\d{3})(?:\s*(?:to|-|–)\s*[\d,]{3,5})?\s+words\b/i; assert.match("Write 1500 words about bread", target); assert.match("an article of at least 1,200 words", target);
  for (const f of ["blog-writer.mjs", "plan-job.mjs", "language-pages.mjs"]) assert.doesNotMatch(read(f), target, f); assert.match(read("plan-job.mjs"), /no length to fill/);
});
test("6 · A REAL AUTHOR the client chose, or it is said", () => { assert.deepEqual(rules({ ...good, author: "" }, ctx), [6]); assert.deepEqual(rules({ title: good.title, html: good.html }, ctx), [], "a page type with no byline is not asked for one"); });
test("7 · HONEST DATES: 'last checked' is the oldest fact's day, never today's because the page was made again", () => {
  const h = '<main><p class="checked" data-last-checked="2026-12-20">Last checked: 2026-12-20</p><details data-need-id="a"><summary>Q?</summary><p>A fact. <span class="src"> · checked 2026-11-03</span></p></details><details data-need-id="b"><summary>R?</summary><p>B fact. <span class="src"> · checked 2026-12-19</span></p></details></main>', out = oldestLastChecked(h);
  assert.match(out, /Last checked: 2026-11-03/); assert.doesNotMatch(out, /2026-12-20/); assert.equal(oldestLastChecked(out), out, "made again, nothing changes");
});
test("8 · NOT SOMEBODY'S TEXT TURNED AROUND: a page that shares a third with another is stopped", () => assert.deepEqual(rules(good, { ...ctx, others: [{ title: "Theirs", url: "https://other.example/", text: "Bread course in Leeds The course costs 40 pounds and lasts 3 hours. Come along." }] }), [8]));
test("9 · LINKS: a page of the client's that does not open, and a paid link without its mark, are named; an open page and a marked link pass", () => {
  const w = (a) => rules({ ...good, html: `${good.html}<p>${a}</p>` }, ctx); assert.deepEqual(w('<a href="/gone">gone</a>'), [9]); assert.deepEqual(w('<a href="/book">book</a>'), []); assert.deepEqual(w('<a data-paid href="https://p.example/">p</a>'), [9]); assert.deepEqual(w('<a data-paid rel="sponsored" href="https://p.example/">p</a>'), []);
});
test("10 · WRITTEN FOR A READER: a phrase said over and over, and a sentence that is a list of places, are named", () => {
  assert.ok(rules({ ...good, keyword: "bread course", html: `<p>${"A bread course is a bread course. ".repeat(8)}</p>` }, ctx).includes(10)); assert.ok(rules({ ...good, html: `${good.html}<p>We serve Leeds, York, Hull, Bath, Ely, Ripon, Wells, Derby, Truro, Exeter.</p>` }, ctx).includes(10));
});
test("11 · THE MARKUP SAYS WHAT THE READER SEES", () => {
  const ld = (o) => `${good.html}<script type="application/ld+json">${o}</script>`, q = (a) => JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: "Bread course in Leeds", acceptedAnswer: { "@type": "Answer", text: a } }] });
  assert.deepEqual(rules({ ...good, html: ld(q("You bake two loaves and take them home.")) }, ctx), []); assert.deepEqual(rules({ ...good, html: ld(q("Every guest gets a free apron.")) }, ctx), [11]); assert.deepEqual(rules({ ...good, html: ld("{not json") }, ctx), [11]);
});
test("12 · AI PICTURES AND AI PRODUCT TEXTS CARRY GOOGLE'S MARK; a page that is no product gets no feed line", () => {
  const f = productFeed([{ url: "https://s.example/products/mug", title: 'A "big" mug', description: "Holds tea." }, { url: "https://s.example/about", title: "About", description: "Us" }]); const lines = f.trim().split(/\r?\n/);
  assert.equal(lines.length, 2); assert.match(lines[0], /structured_title.*structured_description/); assert.match(lines[1], /trained_algorithmic_media:/); assert.doesNotMatch(f, /about/); assert.equal(productFeed([{ url: "https://s.example/about", title: "a", description: "b" }]), null);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"); assert.match(JSON.stringify(labelOf(labelImage(png, { type: SOURCE_TYPES.ai, alt: "A mug" }))), new RegExp(SOURCE_TYPES.ai));
});
test("13 · LANGUAGE VERSIONS name each other, and a page in another language is written from that language's own searches", () => {
  const O = "https://s.example", H = (x) => `<html lang="en"><head><title>${x}</title></head><body><main><h1>${x}</h1></main></body></html>`, d = [{ url: `${O}/a`, title: "A", html: H("A") }, { url: `${O}/a-de`, title: "A de", html: H("A de") }]; linkLanguages(d, (u) => (u.endsWith("-de") ? { lang: "de", base: "A" } : null));
  for (const x of d) { assert.equal((x.html.match(/hreflang=/g) ?? []).length, 3); assert.match(x.html, /hreflang="x-default"/); } assert.match(read("language-pages.mjs"), /search/);
});
test("14 · NO PROMISE of a place on Google or in an AI answer; saying nobody can promise it is fine", () => {
  const w = (s) => rules({ ...good, html: `${good.html}<p>${s}</p>` }, ctx); for (const s of ["We guarantee you rank first on Google.", "You will be cited by ChatGPT.", "Be #1 on Google with us.", "An llms.txt improves your place on Google."]) assert.ok(w(s).includes(14), s); assert.deepEqual(w("Nobody can promise a place in AI answers."), []);
});
test("15 · ADVICE FOLLOWS WHAT EACH ASSISTANT CITES: only for those that answered without the client, each with its study; none when all named them", () => {
  const r = (engine, mentioned, more = {}) => ({ question: "q", engine, mentioned, ...more }), a = engineAdvice([r("chatgpt", false), r("gemini", false), r("claude", true), r("perplexity", false, { fail: "no key" }), r("aio", false, { none: true })]);
  assert.deepEqual(a.map((x) => x.engines), [["gemini"], ["chatgpt"]]); assert.match(a[0].do, /YouTube/); assert.match(a[1].do, /forums/); assert.deepEqual(engineAdvice([r("chatgpt", true)]), []);
  for (const x of ENGINE_ADVICE) { assert.match(x.why, /20\d\d/); for (const e of x.engines) assert.ok(ENGINES[e], e); assert.equal(pageFaults({ title: "", html: `<p>${x.do} ${x.why}</p>` }).filter((f) => f.rule === 14).length, 0); } assert.match(read("seo-jobs.mjs"), /engineAdvice\(last\.rows\)/);
});
test("16 · NOT IN GOOGLE AFTER FOUR WEEKS: improve it or join it to the nearest page, never more of the same; a young or indexed page is left alone", () => {
  const O = "https://s.example", p = (path, title, state, since) => ({ url: O + path, title, state, since }), a = pruneAdvice([p("/bread-oven-guide", "Bread oven guide", "indexed", null), p("/bread-oven-tips", "Bread oven guide tips", "crawled-not-indexed", "2026-11-01"), p("/salt", "Salt", "crawled-not-indexed", "2026-11-01"), p("/new", "New", "crawled-not-indexed", "2026-12-15")], { on: "2026-12-20" });
  assert.deepEqual(a.map((x) => x.url), [`${O}/bread-oven-tips`, `${O}/salt`]); assert.match(a[0].do, /Join it to .*bread-oven-guide/); assert.match(a[1].do, /only this page can say/);
});
