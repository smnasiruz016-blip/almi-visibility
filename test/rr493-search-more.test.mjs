/** RR-493 · CNT-08, PSEO-06, INT-05, REP-06, CNT-15, CNT-11, KW-10, SOC-07, SOC-08, SOC-09: the parts added to jobs that were there. */
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { deflateSync, crc32 } from "node:zlib";
import { compareExport, decayOf, refreshAdvice, pruneAdvice, landingOf, docsScript, siteDifficulty, feeling, searchMore, joinParts } from "../desktop/search-more.mjs";
import { labelImage, labelOf, SOURCE_TYPES } from "../desktop/image-label.mjs";
import { weeklyReport } from "../desktop/autopilot.mjs";

const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]); };
const IHDR = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]), PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk("IHDR", IHDR), chunk("IDAT", deflateSync(Buffer.from([0, 9]))), chunk("IEND", Buffer.alloc(0))]), JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xda, 0, 2, 7, 0xff, 0xd9]);
const make = (d = {}) => { const files = {}, saved = {}; let t = Date.parse("2026-12-20T12:00:00Z"); const load = (i, n) => structuredClone(files[n] ?? {}), keep = (i, n, x) => { files[n] = structuredClone(x); }; const m = searchMore({ d: { productOf: () => ({ name: "AlmiOET", site: "https://right.example", subject: "oet" }), saveFile: (i, n, b) => { saved[n] = b; return `C:/x/${n}`; }, ...d }, load, keep, buyer: () => ({ live: d.live }), getHtml: d.getHtml ?? (async () => null), today: () => new Date(t).toISOString().slice(0, 10), now: () => t, pace: async () => {}, hostOf: (u) => { try { return new URL(/^https?:/.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, ""); } catch { return null; } }, countryName: (c) => ({ us: "United States", gb: "United Kingdom" })[c] ?? null, listOf: (x) => String(x).split(",") }); return { m, files, saved, move: (n) => { t += n * 864e5; } }; };

test("1 · THE LABEL is inside the file, read back, and the picture itself is untouched; a second label replaces the first", () => {
  for (const [f, type] of [[PNG, SOURCE_TYPES.ai], [JPG, SOURCE_TYPES.mixed]]) { const a = labelImage(f, { type, alt: 'A "blue" mug & cup' }); assert.deepEqual(labelOf(a), { type, alt: 'A "blue" mug & cup' }); assert.equal(labelOf(f), null); const b = labelImage(a, { type: SOURCE_TYPES.drawn, alt: "x" }); assert.equal(labelOf(b).type, "algorithmicMedia"); assert.equal(b.toString("latin1").split("DigitalSourceType=").length, 2); }
  const a = labelImage(PNG, {}); assert.ok(a.includes(PNG.subarray(33)) && a.subarray(0, 33).equals(PNG.subarray(0, 33))); let i = 8; while (i < a.length) { const n = a.readUInt32BE(i); assert.equal(a.readUInt32BE(i + 8 + n), crc32(a.subarray(i + 4, i + 8 + n))); i += 12 + n; } assert.equal(labelImage(Buffer.from("GIF89a")), null);
});

test("2 · PAGES LOSING CLICKS, from Google or from its own export; a small wobble is not a loss; the advice comes from the page as it is", async () => {
  const x = compareExport("Top pages,12/17/25 - 3/16/26 Clicks,9/17/25 - 12/16/25 Clicks,a Impressions\nhttps://right.example/a,10,40,1\nhttps://right.example/b,96,100,1\nhttps://right.example/c,0,3,1"); assert.deepEqual(decayOf(x.rows).map((r) => [r.page.slice(-1), r.lost]), [["a", 30]]); assert.ok(compareExport("Page,Clicks\nx,1").why);
  const html = '<title>OET letter 2024</title><script>{"dateModified":"2026-01-02"}</script><h2>Reading</h2><p>writing sample letters here</p>', a = refreshAdvice({ html, today: "2026-12-20", lost: [{ query: "oet speaking cards" }, { query: "writing samples" }] }).join(" "); for (const w of [/no longer says: "oet speaking cards"/, /own heading to: "writing samples"/, /still says 2024/, /Last changed 2026-01-02/]) assert.match(a, w);
  const g = { analytics: async (s, o) => (o.dimensions[0] === "page" ? [{ keys: ["https://right.example/a"], clicks: o.endDate > "2026-12-01" ? 5 : 50 }] : [{ keys: ["oet speaking cards"], clicks: o.endDate > "2026-12-01" ? 1 : 30 }]) }, w = make({ gscSite: () => "s", google: g, getHtml: async () => html }); assert.match((await w.m.site.press.decay("p", {})).line, /^1 pages lost clicks.*50 → 5/); assert.equal(w.files.site.decay.rows[0].queries[0].lost, 29); assert.match((await make().m.site.press.decay("p", {})).refused, /Sign in to Google/);
});

test("3 · INDEXED OR NOT, by Google's word; after four weeks: join it or noindex it; no answer is never 'not indexed'", async () => {
  const st = { a: "Submitted and indexed", b: "Crawled - currently not indexed", c: "Discovered - currently not indexed", d: null }, w = make({ gscSite: () => "s", livePages: () => ["a", "b", "c", "d"].map((k) => ({ url: `https://right.example/${k}-oet`, title: { a: "OET letter for nurses", b: "OET letter nurses", c: "Parking fees", d: "x" }[k] })), google: { inspect: async (s, u) => { const c = st[u.split("/").pop()[0]]; return c && { inspectionResult: { indexStatusResult: { coverageState: c } } }; } } });
  assert.match((await w.m.site.press.indexed("p")).line, /1 of 4/); assert.equal(w.files.site.index.advice.length, 0); w.move(29); await w.m.site.press.indexed("p"); const a = w.files.site.index.advice; assert.deepEqual(a.map((y) => [y.url.slice(-5), y.since, /Join it to .*a-oet/.test(y.do), /noindex/.test(y.do)]), [["b-oet", "2026-12-20", true, false], ["c-oet", "2026-12-20", false, true]]); assert.equal(pruneAdvice([{ url: "https://x.example/a", state: "unknown", since: "2020-01-01" }], { on: "2026-12-20" }).length, 0);
  const run = (sc) => weeklyReport([{ on: "2026-12-19T00:00:00Z", steps: [{ key: "engines", data: { inGoogle: null, searchConsole: sc } }] }], { since: Date.parse("2026-12-14"), now: Date.parse("2026-12-20"), budget: 1 }).text; assert.ok(!/connect Search Console/.test(run(true))); assert.match(run(false), /connect Search Console/);
});

test("4 · VISITS BY LANDING PAGE with the assistants' share; without a source column it says so, never 0", async () => {
  const r = landingOf("# GA\nLanding page + query string,Session source,Sessions\n/a,chatgpt.com,7\n/a,google,\"1,000\"\n/b,perplexity.ai,3\nGrand total,,1010"); assert.deepEqual([r.total, r.ai, r.rows[0].from], [1010, 10, { ChatGPT: 7 }]); assert.equal(landingOf("Landing page,Sessions\n/a,5").ai, null); assert.ok(landingOf("a,b\n1,2").why);
  const w = make(); await w.m.site.press.visits("p", { landing: "Landing page,Sessions\n/a,5" }); assert.match(w.m.site.sections("p")[0].read, /cannot be told apart/);
});

test("5 · TASKS by effect, marked done and opened again; a later check that still finds it says so", async () => {
  let checked = "2026-12-19"; const w = make({ tasks: () => [{ id: "a", what: "Small", effect: 2, checked }, { id: "b", what: "Big", effect: 9, checked }] }); await w.m.site.press.done("p", { doneNumbers: "1" }); const row = () => w.m.site.sections("p")[0].table.rows[0]; assert.deepEqual(row(), [1, "Big", 9, "2026-12-20"]); checked = "2026-12-21"; assert.match(row()[3], /still finds it/); await w.m.site.press.done("p", { doneNumbers: "1" }); assert.equal(row()[3], ""); assert.ok((await w.m.site.press.done("p", { doneNumbers: "9" })).refused);
});

test("6 · THE SCORE IN GOOGLE DOCS: the script runs as Google runs it, rises with the text, and a brief cannot break out of it", async () => {
  const evil = '*/ "); evil(); //</script>', code = docsScript({ keyword: "oet letter", topics: ["case notes", "reader", evil], questions: ["How long is an OET letter?"], words: 20 }), L = { NORMAL: 0, SUBTITLE: 1, HEADING1: 2 }; let doc = [], shown; const box = vm.createContext({ DocumentApp: { ParagraphHeading: L, getActiveDocument: () => ({ getBody: () => ({ getParagraphs: () => doc.map(([h, t]) => ({ getHeading: () => h, getText: () => t })) }) }), getUi: () => ({ showSidebar: (p) => { shown = p; } }) }, HtmlService: { createHtmlOutput: (h) => ({ h, setTitle() { return this; } }) }, evil: () => { throw new Error("ran"); } }); vm.runInContext(code, box);
  doc = [[0, "Hello"]]; const low = vm.runInContext("getScore()", box); doc = [[2, "OET letter"], [0, "An OET letter uses case notes for its reader. " + "word ".repeat(20)], [2, "How long is an OET letter"], [2, "b"], [2, "c"]]; const high = vm.runInContext("getScore()", box); assert.ok(low.score < 10 && high.score > 75, `${low.score} ${high.score}`); assert.ok(low.left.includes("Subject: case notes") && !high.left.includes("Subject: case notes")); vm.runInContext("showScore()", box); assert.match(shown.h, /textContent/); assert.ok(!/UrlFetch|https?:/.test(code));
  assert.ok((await make().m.onpage.press.docs("p")).refused);
});

test("7 · DIFFICULTY FOR ONE SITE changes with the site, and never rises above anyone's", async () => {
  assert.ok(siteDifficulty("oet letter", 50, [{ word: "oet letter sample", place: 2 }], 5000) < siteDifficulty("oet letter", 50, [], 5)); assert.ok(siteDifficulty("x y", 50, [], 0) <= 50); assert.equal(siteDifficulty("x", null, [], 0), null);
  const w = make({ live: async (p, t) => ({ ok: true, result: [{ total_count: t.target === "big.example" ? 90000 : 0, items: t.target === "big.example" ? [{ keyword_data: { keyword: "oet letter" }, ranked_serp_element: { serp_item: { rank_group: 1 } } }] : [] }] }) }); w.files.words = { current: "k", sets: { k: { seed: "oet", country: "us", language: "en", rows: [{ text: "oet letter", difficulty: 40, monthly: 10 }] } } }; await w.m.words.press.mine("p", { mineSite: "big.example" }); const big = w.files.words.mine.rows[0].mine; await w.m.words.press.mine("p", { mineSite: "new.example" }); assert.ok(big < w.files.words.mine.rows[0].mine); assert.equal(w.files.words.mine.rows[0].mine, 40);
});

test("8 · ACCOUNTS side by side, growth only from a second day; MENTIONS with a feeling, a page that does not name the brand left out", async () => {
  let subs = 100; const w = make({ youtube: () => ({ ready: true, latest: async (h) => ({ channel: { found: h !== "@no", title: h, subscribers: subs }, videos: [{ views: 1000, likes: 40, comments: 10, publishedAt: "2026-12-15T00:00:00Z" }] }) }), live: async () => ({ ok: true, result: [{ items: [{ url: "https://n.example/1", domain: "n.example", content_info: { title: "AlmiOET is poor", connotation_types: { negative: 0.7, positive: 0.1, neutral: 0.2 } } }, { url: "https://n.example/2", content_info: { title: "Other" } }] }] }) });
  assert.match((await w.m.social.press.rivals("p", { rivals: "@me\n@no\ninstagram | right | 1,000 | 50 | 8" })).line, /^2 accounts read\. Not read: @no/); let s = w.m.social.sections("p")[0]; assert.match(s.table.rows[0][2], /second day/); assert.equal(s.table.rows[0][4], 5); assert.equal(s.table.rows[1][4], 5); w.move(7); subs = 130; await w.m.social.press.rivals("p", {}); assert.equal(w.m.social.sections("p")[0].table.rows[0][2], "+30");
  assert.match((await w.m.social.press.listen("p", {})).line, /^1 pages speak about AlmiOET: 0 well, 0 plainly, 1 badly/); assert.equal(feeling({}), null);
});

test("9 · PARTS JOIN a job without hiding its own; the same step name twice stops the build; every section says its source", async () => {
  const V = { image: () => ({ sections: [{ title: "own" }], fields: [], buttons: [{ press: "check" }] }) }, P = { image: { check() {} } }, w = make(); joinParts(V, P, { image: w.m.image }); assert.deepEqual(V.image("p").buttons.map((b) => b.press), ["check", "label"]); assert.throws(() => joinParts(V, P, { image: w.m.image }), /already has a step label/);
  assert.equal((await P.image.label("p", { made: `data:image/png;base64,${PNG.toString("base64")}`, how: "ai", madeAlt: "A blue mug" })).ok, true); assert.equal(labelOf(Object.values(w.saved)[0]).alt, "A blue mug"); assert.ok((await P.image.label("p", { made: "data:image/gif;base64,AA", madeAlt: "A blue mug" })).refused); assert.ok(V.image("p").sections[0].read);
});
