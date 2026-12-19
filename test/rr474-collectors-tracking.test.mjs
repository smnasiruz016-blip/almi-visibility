/**
 * 🔴 RR-474 items 13–16 · the country facts inside $3 a day, the owner's report red when it must be, AlmiVisibility in every product list, the
 * keyword totals week by week, and what happens on the live site stored. Every name, site and figure here is invented — no network, no key.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HARD_CAP_USD, collectorsCapOf } from "../site/collectors-day.mjs";
import { runCountryFacts, searchAgainAfter, capsOf, CF_COLLECTOR } from "../site/cf-collector.mjs";
import { runTestDates } from "../site/cf-dates.mjs";
import { cfMemoryStore } from "../site/cf-store.mjs";
import { costOf, CF_AI, CF_COLLECT_MODEL, councilQuestion, productQuestion } from "../site/cf-ai.mjs";
import { cachedPages } from "../site/page-cache.mjs";
import { kvStore } from "../site/limits.mjs";
import { factReds, weekFactsOf, FACT_LIMITS } from "../site/owner-status.mjs";
import { standsOnPage, quoteOnPage, governmentHost } from "../desktop/country-facts.mjs";
import { PRODUCT_FACTS, FACT_PRODUCTS, ownerSite } from "../desktop/product-facts.mjs";
import { memoryStore } from "../site/kw-store.mjs";
import { ownTopics } from "../site/almiseo.mjs";
import { createApp } from "../site/app.mjs";
import { runFreeTest } from "../site/free-test.mjs";
import { isVisit, keep, visitTotals } from "../site/leads.mjs";

const ON = "2026-12-19", T0 = Date.parse(`${ON}T10:00:00Z`);
const ENV_AI = { ANTHROPIC_API_KEY: "sk-ant-test-not-a-real-key-0000000000" };
const noReader = () => ({ read: async (url) => ({ ok: false, url, why: "the page answered 404", checkedOn: ON }), raw: async () => null, requests: () => 0, sitemapOf: async () => ({ ok: false, urls: [] }) });
function fakeKv() {
  const m = new Map();
  const fetchImpl = async (_u, init) => ({ ok: true, status: 200, json: async () => JSON.parse(init.body).map(([cmd, k, ...a]) => { const C = cmd.toUpperCase(); if (C === "SET") { if (a.includes("NX") && m.has(k)) return { result: null }; m.set(k, String(a[0])); return { result: "OK" }; } if (C === "GET") return { result: m.get(k) ?? null }; if (C === "GETDEL") { const v = m.get(k) ?? null; m.delete(k); return { result: v }; } if (C === "DEL") return { result: m.delete(k) ? 1 : 0 }; if (C === "INCR" || C === "DECR") { const v = Number(m.get(k) ?? 0) + (C === "INCR" ? 1 : -1); m.set(k, String(v)); return { result: v }; } return { result: 1 }; }) });
  return { m, fetchImpl, kv: kvStore({ url: "https://kv.example", token: "t" }, { fetchImpl }) };
}

/* ── 14c · the cap ── */
test("item 14c · spending above $3 a day is impossible: whatever the setting says, whatever other collectors spent, run after run, dates after facts", async () => {
  assert.equal(HARD_CAP_USD, 3);
  for (const [set, want] of [["5", 3], ["10", 3], ["2.5", 2.5], ["", 2], ["-1", 2], ["nonsense", 2]]) assert.equal(collectorsCapOf({ COUNTRY_FACTS_AI_USD_PER_DAY: set }), want, `setting ${set}`);
  assert.equal(capsOf({ COUNTRY_FACTS_AI_USD_PER_DAY: "50" }).aiUsd, 3);
  const env = { ...ENV_AI, COUNTRY_FACTS_AI_USD_PER_DAY: "50", COUNTRY_FACTS_READS_PER_DAY: "100000" };
  for (const otherUsd of [0, 1.4]) {
    const store = cfMemoryStore(); let asks = 0;
    const ai = async () => { asks++; return { ok: true, data: { councils: [], rules: [], facts: [], questions: [], answers: [] }, usd: 0.09, searches: 3, results: [] }; };
    for (let i = 0; i < 12; i++) await runCountryFacts({ store, env, reader: noReader(), ai, now: () => T0, otherUsd });
    for (let i = 0; i < 12; i++) await runTestDates({ store, env, reader: noReader(), ai, now: () => T0, otherUsd });
    const day = await store.spend(ON);
    assert.ok(asks > 5, `it worked until the cap (${asks} questions)`);
    assert.ok(day.aiUsd + otherUsd <= 3, `$${day.aiUsd.toFixed(2)} + $${otherUsd} of others is over $3`);
    assert.ok(Math.abs(day.aiUsd - asks * 0.09) < 1e-6, "every answer's money is counted once — no more, no less");
  }
});

test("item 14c · money spent in a run the server cut off is still counted: it is written after each answer, not at the end", async () => {
  const store = cfMemoryStore(); let n = 0;
  const ai = async () => { if (++n === 3) throw new Error("the server stopped this run"); return { ok: true, data: { councils: [], rules: [], facts: [] }, usd: 0.2, searches: 1, results: [] }; };
  await runCountryFacts({ store, env: { ...ENV_AI, COUNTRY_FACTS_READS_PER_DAY: "1000" }, reader: noReader(), ai, now: () => T0 }).catch(() => {});
  assert.ok(Math.abs((await store.spend(ON)).aiUsd - 0.4) < 1e-9);
});

/* ── 14b · the fixes ── */
test("item 14b · extraction uses the cheapest model (the judge stays on Sonnet); a search nobody can answer backs off; a country never tried comes before a refresh", async () => {
  assert.match(CF_COLLECT_MODEL, /haiku/); assert.match(CF_AI.model, /sonnet/);
  assert.equal(councilQuestion({ country: "Pakistan", subject: "OET", professions: ["nursing"], known: [], tried: {}, unread: [] }).model, CF_COLLECT_MODEL);
  assert.equal(productQuestion({ country: "Pakistan", name: "X", parts: ["fee"], info: { fee: { name: "fee", ask: "the fee" } }, bodies: [], tried: {} }).model, CF_COLLECT_MODEL);
  const u = { input_tokens: 1e6, output_tokens: 1e5 }; assert.ok(costOf(u, CF_COLLECT_MODEL) < costOf(u, CF_AI.model) / 5, "at least five times cheaper");
  assert.deepEqual([1, 2, 3, 4, 5, 6, 49].map(searchAgainAfter), [1, 2, 4, 8, 16, 30, 30]);
  /* two countries: one tried 40 days ago (its refresh is due), one never tried → the new one is asked first */
  const store = cfMemoryStore(); for (const t of ["questions", "councils", "rules"]) await store.setTask("India", t, { day: "2026-10-20", state: "done" });
  const asked = []; const ai = async (q) => { asked.push(/\bIndia\b/.test(JSON.stringify(q)) ? "India" : "Kenya"); return { ok: true, data: { councils: [], rules: [], facts: [] }, usd: 0.01, searches: 1, results: [] }; };
  await runCountryFacts({ store, env: { ...ENV_AI, COUNTRY_FACTS_READS_PER_DAY: "1000" }, reader: noReader(), ai, now: () => T0, products: ["oet"], countries: ["India", "Kenya"] });
  assert.equal(asked[0], "Kenya", `first asked: ${asked.slice(0, 4)}`);
});

test("item 14b · a fact passes with the page's MEANING, never with another number, another rule or a missing negation", () => {
  const page = "The registration fee for overseas applicants is 250 dollars. You must hold a pass in all four parts of the test within two years of your application. Results are not accepted after that time.";
  const said = "Overseas applicants pay a registration fee of 250 dollars";
  assert.equal(quoteOnPage(said, page), false, "not word for word"); assert.equal(standsOnPage(said, page), true, "the same meaning");
  assert.equal(standsOnPage("Overseas applicants pay a registration fee of 350 dollars", page), false, "another number");
  assert.equal(standsOnPage("Results are accepted after that time", page), false, "the page says NOT");
  assert.equal(standsOnPage("Applicants must send a certified copy of their passport and birth record", page), false, "not on the page");
  for (const h of ["canada.ca", "citizensinformation.ie", "health.gov.au", "gov.pk"]) assert.ok(governmentHost(h), h);
  for (const h of ["gov-jobs-portal.com", "notcanada.ca.example.com", "visa-help.org"]) assert.ok(!governmentHost(h), h);
  assert.ok(ownerSite("oet", "cdn-aus.aglty.io", "https://cdn-aus.aglty.io/oet/guide.pdf")); assert.ok(!ownerSite("oet", "cdn-aus.aglty.io", "https://cdn-aus.aglty.io/another-company/guide.pdf"), "only the test owner's own folder");
});

test("item 14b · a page read this week is not read again; a page that could not be read is never kept", async () => {
  const K = fakeKv(); let n = 0;
  const reader = cachedPages({ ...noReader(), read: async (url) => { n++; return /ok/.test(url) ? { ok: true, url, title: "T", h1: "H", text: "The fee is 10.", checkedOn: ON } : { ok: false, url, why: "403" }; } }, { kv: K.kv });
  const a = await reader.read("https://body.example/ok"), b = await reader.read("https://body.example/ok"); assert.equal(n, 1); assert.equal(b.text, a.text); assert.equal(b.checkedOn, ON, "with the day it was really read");
  await reader.read("https://body.example/refused"); await reader.read("https://body.example/refused"); assert.equal(n, 3);
});

/* ── 14d · the report ── */
test("item 14d · the owner's report is RED over the cap, over 25% failed facts, or over 30 days — and silent when all is well", () => {
  const good = { week: { saved: 100, failed: 25, share: 0.25 }, days: [{ day: "2026-12-18", aiUsd: 2.9 }], todayUsd: 1.2, cap: 3, eta: [{ product: "oet", left: 2, days: 4, date: "2026-12-23", aiDays: 4, readDays: 1 }], today: ON };
  assert.deepEqual(factReds(good), []);
  const codes = (o) => factReds({ ...good, ...o }).map((r) => r.code);
  assert.deepEqual(codes({ todayUsd: 3.2 }), ["OVER_CAP"]); assert.deepEqual(codes({ days: [{ day: "2026-12-18", aiUsd: 4.98 }] }), ["OVER_CAP"], "yesterday's $4.98 is said");
  assert.deepEqual(codes({ week: { saved: 100, failed: 26, share: 0.26 } }), ["FACTS_FAIL"]); assert.deepEqual(codes({ week: { saved: 4, failed: 4, share: 1 } }), [], `fewer than ${FACT_LIMITS.minFacts} facts say nothing`);
  assert.deepEqual(codes({ eta: [{ product: "oet", left: 2, days: 31, date: "2027-01-19", aiDays: 31, readDays: 1 }] }), ["TOO_SLOW"]); assert.deepEqual(codes({ eta: [{ product: "oet", left: 0, days: 99, date: "x" }] }), []);
  const f = (o) => ({ by: "collector", part: "rules", at: `${ON}T08:00:00Z`, status: "confirmed", value: {}, ...o });
  assert.deepEqual(weekFactsOf([f({}), f({ status: "unconfirmed" }), f({ part: "fee" }), f({ at: "2026-11-01T00:00:00Z" }), f({ status: "unconfirmed", value: { recheck: "rr474" } })], ON), { saved: 2, failed: 1, share: 0.5 }, "the daily fee, old facts and the second look are not new facts");
});

/* ── 13 · AlmiVisibility everywhere ── */
test("item 13 · AlmiVisibility is in every product list, once, second after AlmiOET; its questions are collected and stored like any product's", async () => {
  assert.ok(FACT_PRODUCTS.includes("visibility")); assert.equal(ownTopics().filter((t) => t.id === "visibility").length, 1, "once in the topic list");
  assert.ok(!FACT_PRODUCTS.includes("pathway"), "AlmiPathway is not added here (owner)");
  const { DEFAULT_QUEUE } = await import("../site/queue.mjs"); assert.deepEqual(DEFAULT_QUEUE.products.slice(0, 2), ["oet", "visibility"]);
  const store = cfMemoryStore(), asked = [];
  const ai = async (q) => { asked.push(q.template); return { ok: true, data: { councils: [], rules: [], facts: [], answers: [], questions: [] }, usd: 0.01, searches: 1, results: [] }; };
  const r = await runCountryFacts({ store, env: { ...ENV_AI, COUNTRY_FACTS_READS_PER_DAY: "1000" }, reader: noReader(), ai, now: () => T0, products: ["visibility"], countries: ["Pakistan"] });
  assert.equal(r.ok, true); const tasks = await store.tasks(); assert.ok(tasks.get("Pakistan|visibility:questions"), "its questions task ran"); assert.deepEqual([...PRODUCT_FACTS.visibility.parts], ["questions"]);
});

/* ── 15 · the keyword totals ── */
test("item 15 · each week's different keywords since the start — a keyword from two countries or two runs of a week counts once", async () => {
  const s = memoryStore(), save = (day, location, words, k) => s.saveFetch({ kind: "collector", group: "product:oet", seedKey: k, location, language: "en", day, at: `${day}T01:00:00Z`, period: "p", ops: 1, rows: words.map((text) => ({ text, volume: 10 })) });
  await save("2026-12-14", "IN", ["oet", "oet fee"], "a"); await save("2026-12-18", "PK", ["oet", "oet result"], "b"); await save("2026-12-21", "PK", ["oet"], "c");
  assert.deepEqual(await s.weekly(), [{ week: "2026-12-21", keywords: 1 }, { week: "2026-12-14", keywords: 3 }]);
});

/* ── 16 · what happens on the live site is stored ── */
const PERSON = { "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/143", accept: "text/html" };
test("item 16 · a person's page view is counted, a program's is not; a store that fails says so in the log without what was to be stored", async () => {
  const req = (h, method = "GET") => ({ method, headers: h });
  assert.ok(isVisit(req(PERSON))); for (const ua of ["Googlebot/2.1", "curl/8", "GPTBot/1.1", "python-requests/2", "facebookexternalhit/1.1"]) assert.ok(!isVisit(req({ ...PERSON, "user-agent": ua })), ua);
  assert.ok(!isVisit(req(PERSON, "POST"))); assert.ok(!isVisit(req({ ...PERSON, accept: "image/webp" }))); assert.ok(!isVisit(req({ ...PERSON, "sec-purpose": "prefetch" })));
  const lines = []; assert.equal(await keep("lead email", async () => { throw new Error("the site database answered HTTP 500"); }, { log: (l) => lines.push(l) }), false);
  assert.equal(await keep("free test", async () => false, { log: (l) => lines.push(l) }), false); assert.equal(await keep("free test", async () => true, { log: (l) => lines.push(l) }), true);
  assert.deepEqual(lines, ["NOT STORED · lead email · the site database answered HTTP 500", "NOT STORED · free test · no database is connected"]);
  assert.deepEqual(visitTotals([{ day: "2026-12-18", path: "/", n: 2 }, { day: "2026-12-19", path: "/", n: 1 }, { day: "2026-12-19", path: "/pricing", n: 4 }]), { total: 7, days: [{ day: "2026-12-19", n: 5 }, { day: "2026-12-18", n: 2 }], pages: [{ path: "/pricing", n: 4 }, { path: "/", n: 3 }] });
});

test("item 16 · the selling site: one visit, one free test and one lead email go in, and all three are stored and shown; the visitor's address is nowhere", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rr474-")), K = fakeKv(), sent = [];
  const page = '<!doctype html><html lang="en"><head><title>Tested shop</title><meta name="description" content="An invented shop."></head><body><main><h1>Shop</h1><p>Words.</p></main></body></html>';
  const siteFetch = async (u) => (String(u) === "https://tested-shop.example/" ? new Response(page, { status: 200, headers: { "content-type": "text/html" } }) : String(u).endsWith("/robots.txt") ? new Response("User-agent: *\nAllow: /\n", { status: 200, headers: { "content-type": "text/plain" } }) : new Response("no", { status: 404 }));
  const env = { KV_REST_API_URL: "https://kv.example", KV_REST_API_TOKEN: "t", OWNER_ACCESS_KEY: "owner-key-for-tests-only-0123456789abcdef", RESEND_API_KEY: "re_test_not_real" };
  const app = createApp({ mode: "sales", env, dataDir: dir, kvFetch: K.fetchImpl, resolve: async () => [{ address: "93.184.216.34" }], freeTest: (o) => runFreeTest({ ...o, paceMs: 0 }), fetchImpl: siteFetch, stripeFetch: async () => new Response("{}", { status: 404 }), emailFetch: async (u, i) => { sent.push(JSON.parse(i.body)); return new Response(JSON.stringify({ id: "e1" }), { status: 200 }); } });
  const srv = createServer(app); await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const base = `http://127.0.0.1:${srv.address().port}`;
  const read = (n) => (existsSync(join(dir, n)) ? JSON.parse(readFileSync(join(dir, n), "utf8")) : []);
  const post = (f) => fetch(`${base}/score`, { method: "POST", headers: { ...PERSON, "content-type": "application/x-www-form-urlencoded", "x-real-ip": "203.0.113.77" }, body: new URLSearchParams(f) }).then((r) => r.text().then((text) => ({ status: r.status, text })));
  const ticket = async () => /name="ticket" value="([^"]+)"/.exec(await (await fetch(`${base}/`, { headers: PERSON })).text())?.[1];
  try {
    const t1 = await ticket(); assert.ok(t1, "the score form is on"); await fetch(`${base}/`, { headers: { ...PERSON, "user-agent": "Googlebot/2.1" } });
    assert.equal(read("visits.json").reduce((a, v) => a + v.n, 0), 1, "one person, one view — the program is not counted");
    assert.deepEqual(Object.keys(read("visits.json")[0]).sort(), ["day", "n", "path"], "the day, the page, the number — nothing of the visitor");
    const { setTimeout: wait } = await import("node:timers/promises"); await wait(2100); /* a form sent back within 2 seconds is a program's */
    const bad = await post({ url: "tested-shop.example", ticket: t1, email: "not-an-email" }); assert.equal(bad.status, 400); assert.match(bad.text, /does not look right/); assert.equal(read("tests.json").length, 0);
    const t2 = await ticket(); await wait(2100);
    const ok = await post({ url: "tested-shop.example", ticket: t2, email: "Buyer@Example.com" }); assert.equal(ok.status, 200, ok.text.slice(0, 200));
    assert.equal(read("tests.json").length, 1); const [lead] = read("leads.json"); assert.equal(lead.email, "buyer@example.com"); assert.equal(lead.marketing, false, "never assumed"); assert.equal(sent.length, 1); assert.match(ok.text, /We have emailed your full report/);
    const un = /unsubscribe\?t=([^>"]+)/.exec(sent[0].headers["List-Unsubscribe"])[1]; assert.equal((await fetch(`${base}/unsubscribe?t=${un}`, { method: "POST" })).status, 200); assert.equal(read("leads.json")[0].unsubscribed, true);
    const t3 = await ticket(); await wait(2100); assert.equal((await post({ url: "tested-shop.example", ticket: t3 })).status, 200); assert.equal(read("tests.json").length, 2); assert.equal(read("leads.json").length, 1, "no email typed, no lead");
    for (const f of ["tests.json", "leads.json", "visits.json"]) assert.ok(!JSON.stringify(read(f)).includes("203.0.113.77"), `${f} holds the visitor's address`);
  } finally { srv.close(); rmSync(dir, { recursive: true, force: true }); }
});
