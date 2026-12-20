/**
 * RR-493 · AI visitors from a log (AEO-13), visits from assistants (AEO-10), statements about the brand (AEO-06), threads (AEO-15), shopping (AEO-16),
 * and on the visibility screen: country (AEO-11), twenty questions with what the asker wants (AEO-07), the sites cited (AEO-03, AEO-08), the
 * assistants' own searches (AEO-12). Local only: made-up logs, answers and keys.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { logRows, visitorsOf, analyticsOf, csvRows, realStatements, aiWatchJob } from "../desktop/ai-watch-job.mjs";
import { citedSites, orderOf, throughTask, throughAnswer } from "../desktop/ai-visibility.mjs";

const UA = (n) => `Mozilla/5.0 (compatible; ${n}/1.0; +https://example.com/bot)`;
const LOG = [
  `203.0.113.7 - - [18/Dec/2026:10:00:00 +0000] "GET /pricing?x=1 HTTP/1.1" 200 123 "-" "${UA("GPTBot")}"`,
  `203.0.113.8 - - [19/Dec/2026:10:00:00 +0000] "GET /pricing HTTP/1.1" 200 123 "-" "${UA("ChatGPT-User")}"`,
  `203.0.113.8 - - [19/Dec/2026:10:00:01 +0000] "GET /old HTTP/1.1" 404 10 "-" "${UA("ClaudeBot")}"`,
  `203.0.113.8 - - [19/Dec/2026:10:00:01 +0000] "GET /app.js HTTP/1.1" 200 10 "-" "${UA("ClaudeBot")}"`,
  `198.51.100.4 - - [20/Dec/2026:10:00:00 +0000] "GET /guide?utm_source=chatgpt.com HTTP/1.1" 200 99 "-" "Mozilla/5.0 (Windows NT 10.0) Chrome/140"`,
  `198.51.100.5 - - [20/Dec/2026:10:00:00 +0000] "GET /guide HTTP/2" 200 99 "https://www.perplexity.ai/search" "Mozilla/5.0 (iPhone) Safari/18"`,
  `198.51.100.6 - - [20/Dec/2026:10:00:00 +0000] "GET / HTTP/2" 200 99 "https://www.google.com/" "Mozilla/5.0 (iPhone) Safari/18"`, "not a log line"].join("\n");

test("1 · THE LOG: each AI program once, its pages and failures; people sent by assistants; no visitor's address is kept; JSON and CSV logs give the same", () => {
  const rows = logRows(LOG), v = visitorsOf(rows); assert.equal(rows.length, 7); assert.deepEqual([v.first, v.last], ["2026-12-18", "2026-12-20"]);
  assert.deepEqual(v.bots.map((b) => [b.name, b.visits, b.pages, b.failed]).sort(), [["ChatGPT-User", 1, 1, 0], ["ClaudeBot", 2, 2, 1], ["GPTBot", 1, 1, 0]]); assert.deepEqual(v.pages.map((p) => [p.path, p.visits, p.person]), [["/pricing", 2, 1], ["/old", 1, 0]]);
  assert.deepEqual(v.people.map((p) => p.from).sort(), ["ChatGPT", "Perplexity"]); assert.ok(!/203\.0\.113|198\.51/.test(JSON.stringify([rows, v])), "no address");
  const json = [{ timestampInMs: Date.parse("2026-12-19T10:00:00Z"), requestPath: "shop.example/pricing", responseStatusCode: 200, requestUserAgent: UA("GPTBot") }, { timestamp: "2026-12-19T11:00:00Z", proxy: { path: "/b", statusCode: 404, userAgent: [UA("OAI-SearchBot")] } }];
  for (const t of [JSON.stringify(json), json.map((x) => JSON.stringify(x)).join("\n")]) { const j = visitorsOf(logRows(t)); assert.deepEqual(j.bots.map((b) => b.name).sort(), ["GPTBot", "OAI-SearchBot"]); assert.equal(j.first, "2026-12-19"); }
  const c = visitorsOf(logRows(`Time,Path,Status,User Agent\n2026-12-19T10:00:00Z,/a,200,"${UA("PerplexityBot")}, x"`)); assert.equal(c.bots[0].name, "PerplexityBot"); assert.deepEqual(csvRows('a,"b ""c"", d"\n\n1,2')[0], ["a", 'b "c", d']);
});

test("2 · ANALYTICS: the share from assistants, a total line not counted twice, a wrong file refused with the way to the right one", () => {
  const a = analyticsOf("# ----\n# Traffic acquisition\n# 20261120-20261219\nSession source / medium,Engaged sessions,Sessions\ngoogle / organic,50,\"1,800\"\nchatgpt.com / referral,9,150\nchatgpt.com / (none),1,30\nperplexity.ai / referral,2,20\nGrand total,62,2000\n"); assert.deepEqual([a.total, a.ai, a.share, a.what], [2000, 200, 10, "Sessions"]); assert.deepEqual(a.rows[0], { from: "ChatGPT", visits: 180 });
  assert.match(analyticsOf("Page,Views\n/a,3").why, /Traffic acquisition/);
});

test("3 · STATEMENTS: only words that stand in that answer; 'your pages say something else' only with the client's own sentence", () => {
  const answers = [{ engine: "chatgpt", question: "q", answer: "**Right Shop** costs $30 a month and has good support." }], own = "Right Shop: plans from $20 a month.\nOpen every day";
  const r = realStatements([{ answer: 1, quote: "Right Shop costs $30 a month", feeling: "neutral", own_pages: "say something else", own_quote: "plans from $20 a month" }, { answer: 1, quote: "has good support", feeling: "good", own_pages: "say something else", own_quote: "Support is slow" }, { answer: 1, quote: "won an award in 2025", feeling: "good", own_pages: "do not say", own_quote: "" }, { answer: 9, quote: "has good support", feeling: "good", own_pages: "do not say", own_quote: "" }], answers, own);
  assert.deepEqual(r.map((x) => [x.own, x.ownQuote]), [["say something else", "plans from $20 a month"], ["do not say", null]]);
});

test("4 · CITED SITES AND ORDER: the share counts read answers only; the client's own site is marked; the question most assistants miss comes first; a country is sent only when set", () => {
  const rows = [{ question: "a", engine: "claude", mentioned: false, otherSites: ["x.com", "y.com"] }, { question: "b", engine: "claude", mentioned: true, cited: true, otherSites: ["x.com"] }, { question: "c", engine: "claude", fail: "no" }], c = citedSites(rows, { domain: "me.com" });
  assert.deepEqual(c.map((x) => [x.site, x.answers, x.share, x.without]), [["x.com", 2, 100, 1], ["y.com", 1, 50, 1], ["me.com", 1, 50, 0]]); assert.equal(c.find((x) => x.mine).site, "me.com");
  assert.deepEqual(orderOf([{ question: "one", engines: ["a"], citedInstead: [] }, { question: "two", engines: ["a", "b"], citedInstead: ["x"] }]).map((x) => x.question), ["two", "one"]);
  assert.equal(throughTask("q", "m", "de").web_search_country_iso_code, "DE"); assert.ok(!("web_search_country_iso_code" in throughTask("q", "m"))); assert.deepEqual(throughAnswer([{ fan_out_queries: ["sub search"], items: [{ type: "message", sections: [{ text: "hi" }] }] }]).queries, ["sub search"]);
});

const world = ({ ask = null, live = async () => ({ ok: false, why: "off", off: true }) } = {}) => { const files = { aiv: { setup: { brand: "Right Shop" }, runs: [{ rows: [{ engine: "claude", question: "best shop?", mentioned: true, answer: "Right Shop costs $30 a month and is closed on Monday." }] }] } };
  const job = aiWatchJob({ load: (i, j) => files[j] ?? {}, keep: (i, j, x) => { files[j] = structuredClone(x); }, buyer: () => ({ live }), today: () => "2026-12-20", now: () => Date.now(), d: { productOf: () => ({ name: "Right Shop", site: "https://right.example/" }), scan: () => ({ pages: [{ title: "Right Shop", description: "Plans from $20 a month." }] }) }, moneyLine: () => "money", aiArgs: () => ({ key: ask ? "k" : null, ask, allowed: () => true, onUsage: () => {} }), hostOf: (u) => { try { return new URL(u).hostname; } catch { return null; } }, engineName: (e) => e }); return { files, job }; };
test("5 · THE SCREEN: log, statements, threads whose reply names the writer's business (else no draft), shopping runs counted; each table names its source and day", async () => {
  const ask = async (o) => ({ data: o.body.answers ? { statements: [{ answer: 1, quote: "Right Shop costs $30 a month", feeling: "bad", own_pages: "say something else", own_quote: "Plans from $20 a month." }] } : { replies: [{ thread: 1, helps: true, reply: "Try this first. I work for Right Shop." }, { thread: 2, helps: true, reply: "Buy from this great shop now!" }] }, usage: {} });
  const live = async (p, t) => (/llm_scraper/.test(p) ? { ok: true, result: [{ items: [{ type: "chat_gpt_products", items: [{ type: "chat_gpt_products_element", title: "Cup A", price: 9, currency: "USD", merchants: "Shops", url: "https://a.example/1" }, { type: "chat_gpt_products_element", title: "Right Shop cup", price: null, url: "https://b.example/2" }] }] }] } : (assert.match(t.keyword, /site:reddit\.com/), { ok: true, result: [{ items: [{ type: "organic", url: "https://www.reddit.com/r/a/1", title: "Which cup?", description: "I need…" }, { type: "organic", url: "https://www.reddit.com/r/a/2", title: "Other", description: "…" }, { type: "ai_overview" }] }] }));
  const w = world({ ask, live }); for (const [p, i] of [["visitors", { log: LOG }], ["analytics", { analytics: "Source,Sessions\nclaude.ai,5\ndirect,95" }], ["opinion", {}], ["threads", { about: "cups", country: "gb" }], ["shopping", { buy: "best cup" }], ["shopping", {}]]) { const r = await w.job.press[p]("p", i); assert.equal(r.ok, true, `${p} ${r.refused}`); }
  assert.deepEqual(w.files.aiwatch.threads.rows.map((t) => Boolean(t.reply)), [true, false]); assert.equal(w.files.aiwatch.shoppingRuns.length, 2); assert.equal(w.files.aiwatch.shoppingRuns[0].mine, true);
  const v = w.job.view("p"); assert.equal(v.sections.length, 7); for (const s of v.sections) assert.match(s.read, /2026-12-|kept answers/, s.title); assert.match(v.sections.find((s) => /say about/.test(s.title)).lines[0].problem, /Plans from \$20/); assert.ok(!JSON.stringify(w.files.aiwatch).includes("203.0.113"));
  assert.match((await world().job.press.visitors("p", { log: "hello" })).refused, /No log line/); assert.match((await world().job.press.opinion("p")).refused, /Connect your AI/);
});
