/**
 * RR-493 · PSEO-03 + PSEO-04: a page in another language is written for a search people type in that language (never a translated word), and the
 * versions of one page name each other, themselves and the default, with no fault by the app's own site check (WEB-10). Local only.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { nativeWords, titleHolds, linkLanguages, languagePath } from "../desktop/language-pages.mjs";
import { translatePagesAI } from "../desktop/web-ai.mjs";
import { hreflangFaults, pageFacts } from "../desktop/site-health.mjs";
import { seoPages } from "../desktop/seo-pages.mjs";

const ROWS = [{ text: "ielts vorbereitung", monthly: 880, on: "2026-12-20" }, { text: "ielts prüfung kosten", monthly: 320, on: "2026-12-20" }, { text: "ielts nothing", monthly: 0 }, { text: "toefl kurs", monthly: 900 }];
test("1 · NATIVE WORDS: the country's own searches that hold the subject, most searched first, then the questions asked; each with its source", () => {
  const w = nativeWords({ rows: ROWS, questions: ["Wie viel kostet IELTS?", "IELTS Vorbereitung"], subject: "IELTS", country: "de" });
  assert.deepEqual(w.map((x) => x.text), ["ielts vorbereitung", "ielts prüfung kosten", "Wie viel kostet IELTS?"]);
  assert.match(w[0].from, /search data \(DE\), an estimate/); assert.equal(w[2].from, "a question people asked"); assert.equal(w[0].on, "2026-12-20");
  assert.ok(titleHolds("Was kostet die IELTS-Prüfung? Alle Kosten", "ielts prüfung kosten")); assert.ok(!titleHolds("IELTS Gebühren 2026", "ielts prüfung kosten")); assert.ok(titleHolds("雅思考试费用", "雅思"));
});

const answerOf = (pages) => async (u, i) => { answerOf.body = JSON.parse(i.body); return { ok: true, status: 200, json: async () => ({ model: "claude-sonnet-5-5", stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 10 }, content: [{ type: "text", text: JSON.stringify({ pages }) }] }) }; };
const page = (title) => ({ title, content: { answer: "IELTS costs 269 euros in Germany.", steps: ["Book a date"], checklist: ["Passport"], tip: "Book early" } });
const back = (base, search, title) => ({ base, search, title, answer: "IELTS kostet in Deutschland 269 Euro.", steps: ["Termin buchen"], checklist: ["Reisepass"], tip: "Früh buchen" });
test("2 · THE PAGE IS WRITTEN FOR ONE OF THEM: the search goes with the request; a made-up search, a title without it or the same search twice is refused; no known search, no page", async () => {
  const words = nativeWords({ rows: ROWS, subject: "ielts", country: "de" }), ask = (pages) => translatePagesAI({ provider: "anthropic", key: "k", lang: "de", langName: "German", words, pages: pages.map((p) => page(p.base)), fetchImpl: answerOf(pages) });
  const r = await ask([back("IELTS cost", "ielts prüfung kosten", "IELTS Prüfung: Kosten 2026"), back("IELTS prep", "ielts preparation", "IELTS Preparation"), back("IELTS course", "ielts vorbereitung", "IELTS Training"), back("IELTS fee", "ielts prüfung kosten", "IELTS Prüfung Kosten")]);
  assert.match(JSON.stringify(answerOf.body.messages), /ielts vorbereitung/); assert.equal(r.ok, true, r.why);
  assert.deepEqual(Object.keys(r.pages), ["de|IELTS cost"]); assert.deepEqual(r.pages["de|IELTS cost"].search, { text: "ielts prüfung kosten", monthly: 320, from: "search data (DE), an estimate", on: "2026-12-20" });
  assert.deepEqual(r.refused.map((x) => x.base), ["IELTS prep", "IELTS course", "IELTS fee"]); assert.match(r.refused[0].why, /no search people type in German/);
  const none = await translatePagesAI({ provider: "anthropic", key: "k", lang: "de", langName: "German", words: [], pages: [page("x")], fetchImpl: async () => { throw new Error("must not be asked"); } }); assert.equal(none.noWords, true);
});

test("3 · LANGUAGE LINKS: each version names all versions, itself and x-default; the app's own check finds no fault; one that lost its English page names nobody", () => {
  const H = (t) => `<!doctype html><html lang="en"><head><title>${t}</title></head><body><main><h1>${t}</h1></main></body></html>`, O = "https://site.example";
  const drafts = [{ url: `${O}/ielts-cost`, title: "IELTS cost", html: H("IELTS cost") }, { url: `${O}/ielts-cost-de`, title: "IELTS Prüfung Kosten", html: H("IELTS Prüfung Kosten") }, { url: `${O}/ielts-cost-ur`, title: "ur", html: H("ur") }, { url: `${O}/lost-fr`, title: "fr", html: H("fr") }];
  const lang = { [drafts[1].url]: { lang: "de", base: "IELTS cost" }, [drafts[2].url]: { lang: "ur", base: "IELTS cost" }, [drafts[3].url]: { lang: "fr", base: "not here" } };
  assert.equal(linkLanguages(drafts, (u) => lang[u] ?? null), 3); linkLanguages(drafts, (u) => lang[u] ?? null); // the second time changes nothing
  const facts = drafts.map((d) => pageFacts({ url: d.url, html: d.html })); assert.deepEqual(facts.map((f) => f.alternates.length), [4, 4, 4, 0]); assert.deepEqual(hreflangFaults(facts), []);
  assert.equal(facts[1].alternates.find((a) => a.code === "x-default").href, drafts[0].url); assert.equal(languagePath("ielts-cost", "ur"), "/ielts-cost-ur");
});

test("4 · THROUGH THE PAGE MAKER: the German page gets its own plain address and the links; an untranslated page is not made", () => {
  const O = "https://site.example", site = { ok: true, origin: O, readOn: "2026-12-20", robotsTxt: null, sitemapUrls: null, pages: [{ url: `${O}/`, title: "X", h1: "X", h2: [], qa: [], facts: [] }] };
  const claims = [1, 2, 3].map((n) => ({ claimId: `c${n}`, text: `The IELTS test costs 26${n} euros at the centre in Berlin number ${n}.`, link: `https://centre${n}.example/fee`, readOn: "2026-12-19", source: `centre${n}.example`, official: true }));
  const content = (lang) => ({ answer: "The IELTS test costs 261 euros.", steps: [], checklist: [], ...(lang ? { lang } : {}) }), P = [{ kind: "topic", title: "IELTS cost in Germany", questions: [], claims, content: content() }, { kind: "language", lang: "de", base: "IELTS cost in Germany", title: "IELTS Prüfung: Kosten", questions: [], claims, content: content("de") }, { kind: "language", lang: "ur", base: "IELTS cost in Germany", title: "IELTS cost in Germany (Urdu)", questions: [], claims, content: { ...content("ur"), untranslated: true } }];
  const r = seoPages({ site, on: "2026-12-20T00:00:00Z", pagePlan: P, max: 3, subject: "IELTS" }), urls = r.drafts.map((d) => d.url);
  assert.deepEqual(urls, [`${O}/ielts-cost-in-germany`, `${O}/ielts-cost-in-germany-de`], JSON.stringify(r.plan.map((x) => [x.kind, x.question, x.why])));
  assert.deepEqual(hreflangFaults(r.drafts.map((d) => pageFacts({ url: d.url, html: d.html }))), []); assert.ok(r.drafts.every((d) => (d.html.match(/hreflang=/g) ?? []).length === 3)); assert.match(r.drafts[1].html, /<html lang="de"/);
});
