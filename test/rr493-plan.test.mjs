/** RR-493 · CNT-09/13/14, PSEO-01/05/07/08 and the 16 generator rules: the plan, the table of pages, the drafts, the copy check. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { pageFaults, setFaults, plain, PROMISE } from "../desktop/page-rules.mjs";
import { topicMap, calendarOf, localValue, pagesFromTable, planJob, fill } from "../desktop/plan-job.mjs";

const WORDS = [["nurse cv", 900], ["nurse cv template", 500], ["nurse cv templates", 300], ["cv template word", 250], ["nurse salary", 800], ["nurse salary london", 200], ["how much is a nurse salary", 90]].map(([text, monthly]) => ({ text, monthly, question: /^how/.test(text) }));
const rules = (page, ctx) => pageFaults(page, ctx).map((f) => f.rule);

test("1 · THE MAP: one page per meaning, a main page per subject with its supporting pages, then dates on working days only", () => {
  const m = topicMap(WORDS, "nurse"), all = m.flatMap((t) => [t.main.lead, ...t.support.map((s) => s.lead)]); assert.ok(m.some((t) => t.main.lead === "nurse salary" && t.support.some((s) => s.lead === "nurse salary london"))); assert.ok(all.includes("nurse cv template") && !all.includes("nurse cv templates"), "the plural is the same page"); assert.equal(new Set(all).size, all.length);
  const c = calendarOf(m, { start: "2026-12-20", perWeek: 3 }); assert.equal(c.length, all.length); assert.ok(c.every((x) => [1, 3, 5].includes(new Date(x.on).getUTCDay()))); assert.equal(c[0].kind, "main page"); assert.equal(c[1].under, c[0].search); assert.ok(calendarOf(topicMap(Array.from({ length: 90 }, (_, i) => ({ text: `nurse thing${i % 8} word${i}`, monthly: i }))), { start: "2026-12-20", perWeek: 5 }).at(-1).on < "2027-01-19");
});

test("2 · VALUES the way that country writes them; a value of the wrong kind is refused, never guessed", () => {
  assert.equal(localValue("1234.5", "money:EUR", "de").replace(/\s/g, " "), "1.234,50 €"); assert.equal(localValue("1234", "money:GBP", "en-GB"), "£1,234"); assert.equal(localValue("2026-03-07", "date", "de"), "07.03.2026"); assert.equal(localValue("2026-03-07", "date", "en"), "March 07, 2026"); assert.equal(localValue("10", "km", "de").replace(/\s/g, " "), "10 km"); assert.match(localValue("10", "km", "en-GB"), /^6\.2\s?mi/);
  assert.equal(localValue("soon", "date", "de"), null); assert.deepEqual(fill("{{City}} {{fee|money:EUR}} {{none}}", { city: "Bonn", fee: "ask" }, "de").missing, ['"ask" in "fee" is not a money', 'there is no column "none"']);
});

const CITY = ["Berlin", "Hamburg", "Munich", "Cologne", "Leipzig"], csv = (n) => ["city,hospitals,fee,opens,group,language,same", ...Array.from({ length: n }, (_, i) => `${CITY[i % 5]} ${i},${20 + i},${1000 + i * 13},2026-03-${String((i % 28) + 1).padStart(2, "0")},${CITY[i % 5]},en,`)].join("\n"), TPL = "# Nursing jobs in {{city}}\n\n{{city}} has {{hospitals|number}} hospitals.\n\n- Fee: {{fee|money:EUR}}\n- Opens: {{opens|date}}";

test("3 · 50 ROWS → 50 PAGES with the row's own values, a list page that links them all, three links between them, one sitemap", () => {
  const r = pagesFromTable({ csv: csv(50), template: TPL, base: "https://right.example/jobs", hubTitle: "Nursing jobs" }); assert.equal(r.pages.length, 50); assert.equal(r.refused.length, 0);
  r.pages.forEach((p, i) => { assert.ok(p.html.includes(`has ${20 + i} hospitals`)); assert.ok(p.html.includes("<nav><a href=\"https://right.example/jobs/\"")); assert.ok(r.hub.html.includes(`href="${p.url}"`)); assert.ok(p.html.includes(`rel="canonical" href="${p.url}"`)); assert.equal((p.html.match(/<li><a /g) ?? []).length, 3); }); assert.equal((r.sitemap.match(/<loc>/g) ?? []).length, 51); assert.equal(new Set(r.pages.map((p) => p.html)).size, 50);
});

test("4 · A ROW THAT CANNOT MAKE A PAGE is named with its reason; a set that only swaps the name is refused (rule 3); typed code never runs", () => {
  const broken = pagesFromTable({ csv: `${csv(3)}\nBonn,,900,2026-01-01,Bonn,en,\nBerlin 0,9,900,2026-01-01,x,en,\n<script>x</script>,7,900,2026-01-02,x,en,`, template: TPL, base: "https://right.example/jobs/", hubTitle: "J" }); assert.equal(broken.pages.length, 4); assert.deepEqual(broken.refused.map((r) => r.row), [5, 6]); assert.match(broken.refused[0].why, /"hospitals" is empty/); assert.match(broken.refused[1].why, /already used/); assert.ok(!broken.pages.some((p) => p.html.includes("<script>")));
  assert.match(pagesFromTable({ csv: `city,x\n${CITY.map((c) => `${c},1`).join("\n")}`, template: "# Jobs in {{city}}\n\nWe help nurses in {{city}} find the right job quickly and kindly.", base: "https://right.example/", hubTitle: "J" }).why, /facts of its own/);
  const de = pagesFromTable({ csv: "titel,fee,opens,hospitals,language,same,address\nJobs Berlin,1500,2026-03-07,40,de,b,de-berlin\nBerlin jobs,1600,2026-03-08,41,en,b,berlin", template: "# {{titel}}\n\n{{fee|money:EUR}} {{opens|date}} {{hospitals}}", base: "https://right.example/", hubTitle: "J" }); assert.match(de.pages[0].html, /1\.500\s€ 07\.03\.2026/); for (const p of de.pages) assert.equal((p.html.match(/hreflang=/g) ?? []).length, 2);
});

test("5 · THE RULES: each one is broken on purpose and named by its number; a clean page has none", () => {
  const body = "The test has four parts and you can book it online from home. Bring one photo and the passport you booked with, then arrive early.", ok = { title: "Booking", html: `<h1>Booking</h1><p>${body}</p>`, author: "Amina Khan" }, ctx = { facts: body, site: "https://right.example", opens: new Set(["https://right.example/a"]) }; assert.deepEqual(pageFaults(ok, ctx), []);
  assert.deepEqual(rules({ ...ok, html: `${ok.html}<p>It costs 99 dollars.</p>` }, ctx), [2]); assert.deepEqual(rules(ok, { ...ctx, others: [{ title: "Other", text: body }] }), [8]); assert.deepEqual(rules({ ...ok, author: "" }, ctx), [6]);
  assert.deepEqual(rules({ ...ok, html: `${ok.html}<a href="/gone">x</a>` }, ctx), [9]); assert.deepEqual(rules({ ...ok, html: `${ok.html}<a data-paid href="https://ads.example/">x</a>` }, ctx), [9]); assert.deepEqual(rules({ ...ok, html: `${ok.html}<a href="/a">x</a><a data-paid rel="sponsored" href="https://ads.example/">y</a>` }, ctx), []);
  assert.deepEqual(rules({ ...ok, html: `<p>${"book test now. ".repeat(12)}</p>`, keyword: "book test" }), [10]); assert.deepEqual(rules({ ...ok, html: "<p>We serve France, Spain, Italy, Germany, Austria, Poland, Greece, Norway and Sweden.</p>" }), [10]);
  assert.deepEqual(rules({ ...ok, html: `${ok.html}<script type="application/ld+json">{"@type":"Question","name":"Is it free?"}</script>` }, ctx), [11]); assert.deepEqual(rules({ ...ok, html: `${ok.html}<p>We guarantee you rank first.</p>` }, ctx), [14]); assert.ok(!PROMISE.test("We cannot guarantee a place. Check the fee first."));
  assert.equal(setFaults([{ title: "a", html: "<p>same words here</p>", fields: ["1", "2", "3"] }, { title: "b", html: "<p>same words here</p>", fields: ["1", "2", "3"] }]).size, 2); assert.equal(plain("<p>a&amp;b</p><script>x</script>"), "a&b");
});

const OWN = "Our nursing course runs online for twelve weeks with a live teacher and weekly marked homework for every nurse who joins the evening group.", PAGE = `<title>Course</title><h1>Course</h1><p>${OWN}</p>`;
function world({ ask = null, web = [] } = {}) { const files = {}, saved = {}; let calls = 0; const j = planJob({ d: { productOf: () => ({ name: "Right", site: "https://right.example", subject: "nursing" }), scan: () => ({ pages: [{ url: "https://right.example/course", title: "Nursing course online", description: "Twelve weeks", facts: [OWN] }] }), saveFile: (i, n, b) => { saved[n] = String(b); return `C:/x/${n}`; } }, load: (i, n) => structuredClone(files[n] ?? {}), keep: (i, n, x) => { files[n] = structuredClone(x); }, buyer: () => ({ live: async () => { calls++; return { ok: true, result: [{ items: web }] }; } }), getHtml: async () => PAGE, today: () => "2026-12-20", aiArgs: () => ({ key: ask ? "k" : null, ask, allowed: () => true, onUsage: () => {} }), moneyLine: () => "", pace: async () => {}, hostOf: (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return null; } } }); return { j, files, saved, calls: () => calls }; }
const draft = (title, answer) => ({ data: { title, description: "d", answer, sections: [{ heading: "What you do", text: "Each evening you join the group and ask the teacher what you did not follow." }] }, usage: {} });

test("6 · DRAFTS: one per search, kept only when they pass; a made-up number is written again once, then refused; two that say the same are not both kept", async () => {
  let n = 0; let w = world({ ask: async ({ body }) => { n++; return body.faultsOfYourLastText ? draft("Cost", "Ask the office for the fee before you join.") : draft("Cost", "It costs 450 euros."); } }); assert.match((await w.j.press.bulk("p", { list: "nursing course fee" })).line, /^1 drafts/); assert.equal(n, 2); assert.ok(w.saved["Drafts 2026-12-20/nursing-course-fee.html"].includes("Ask the office"));
  w = world({ ask: async () => draft("Cost", "It costs 450 euros.") }); assert.match((await w.j.press.bulk("p", { list: "nursing course fee" })).refused, /450/); assert.deepEqual(w.saved, {});
  w = world({ ask: async () => draft("Same", "Join the evening group online and ask the teacher in person each week you study.") }); assert.match((await w.j.press.bulk("p", { list: "one search\ntwo search" })).line, /1 drafts.*1 were not/); assert.match(w.files.plan.bulk.refused[0].why, /also on "Same"/);
});

test("7 · THE COPY CHECK: over 30% of a page of the client's own, or a sentence word for word elsewhere, is said; a clean text passes; the client's own site is no copy", async () => {
  const pad = "Nurses often ask us what a first lesson looks like, so here is a plain account of one evening from start to finish for people who are curious. ".repeat(1), mine = `${"A quiet room, a notebook and a clear question are all that you need to begin your study with us tonight. ".repeat(1)}${pad}We open with a short talk about your day on the ward and then read one letter aloud together before we mark it.`;
  let w = world(); assert.match((await w.j.press.copy("p", { text: `nursing course online ${OWN} ${OWN} ${mine}` })).line, /^Do not publish/); assert.ok(w.files.plan.copy.worst > 30); w = world(); assert.match((await w.j.press.copy("p", { text: `nursing course ${mine}` })).line, /^No copy found/); assert.ok(w.calls() > 0);
  const hit = (url) => [{ type: "organic", url, description: mine }]; w = world({ web: hit("https://thief.example/x") }); assert.equal((await w.j.press.copy("p", { text: mine })).line.startsWith("Do not"), true); w = world({ web: hit("https://www.right.example/x") }); assert.equal((await w.j.press.copy("p", { text: mine })).line.startsWith("No copy"), true); assert.match((await w.j.press.copy("p", { text: "short" })).refused, /60 words/);
});
