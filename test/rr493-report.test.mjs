/** RR-493 · REP-04/05/08/09, INT-08, INT-09: the PDF, its logo, its summary, the sheet, and what an assistant on this computer may read. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { withChange, strayNumbers, ruleSummary, csvOfRows, reportHtml, reportJob, drawPdf } from "../desktop/report-job.mjs";
import { answerMcp, localHost, TOOLS } from "../desktop/mcp.mjs";
import { browserPath } from "../desktop/render-page.mjs";

const row = (what, number, on = "2026-12-20", kind = "measured") => ({ what, number: String(number), kind, source: "a source", on });
const ROWS = [row("Website score, of 100", 81), row("Words in the top 10", "12 of 40 positions"), { what: "Page speed", number: "not run yet", kind: "–", source: "–", on: "–" }];
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
function world({ ask = null, draw } = {}) { const files = {}, saved = {}; let day = "2026-12-20", rows = ROWS, on = false; const job = reportJob({ d: { numbers: () => rows, worse: () => [{ what: "2 searches fell 5 places", step: "Look.", sample: ["cups"] }], todo: () => ["Fix the title"], saveFile: (i, n, b) => { saved[n] = b; return `C:/x/${n}`; }, productOf: () => ({ name: "Right Shop", site: "https://right.example" }), assistant: { on: () => on, set: (v) => { on = v; }, address: () => "http://127.0.0.1:1/mcp" } }, load: (i, j) => structuredClone(files[j] ?? {}), keep: (i, j, x) => { files[j] = structuredClone(x); }, aiArgs: () => ({ key: ask ? "k" : null, ask, allowed: () => true, onUsage: () => {} }), today: () => day, draw: draw ?? (async (h) => Buffer.from(h)) }); return { job, files, saved, set: (d, r) => { day = d; rows = r ?? rows; } }; }

test("1 · THE PAGE: each number with its source and day, the client's logo and name in place of ours, nothing typed runs as code, change only against an earlier day", async () => {
  const w = world(); assert.equal((await w.job.press.make("p", { firm: "Best <b>Agency</b>", colour: "#aa0000", logo: PNG })).ok, true); let h = String(w.saved["right-shop-2026-12-20.pdf"]); assert.ok(h.includes(PNG)); assert.ok(h.includes("Best &lt;b&gt;Agency")); assert.ok(!h.includes("AlmiVisibility")); assert.match(h, /measured; a source; 2026-12-20/); assert.ok(!/[▲▼]/.test(h)); await w.job.press.make("p", {}); assert.ok(!/[▲▼]/.test(String(w.saved["right-shop-2026-12-20.pdf"])), "the same day is no earlier report");
  w.set("2026-12-27", [row("Website score, of 100", 85, "2026-12-27"), ROWS[1], ROWS[2]]); await w.job.press.make("p", {}); h = String(w.saved["right-shop-2026-12-27.pdf"]); assert.match(h, /▲ 4/); assert.ok(h.includes(PNG), "the logo is kept");
  assert.match((await w.job.press.make("p", { logo: "data:text/html;base64,AAAA" })).refused, /logo/); assert.match((await w.job.press.make("p", { colour: "red;}" })).refused, /colour/); assert.equal((await world({ draw: async () => null }).job.press.make("p", {})).refused.includes("browser"), true);
});

test("2 · A REAL PDF is drawn by this computer's browser", { skip: browserPath() ? false : "no browser here" }, async () => { const pdf = await drawPdf(reportHtml({ name: "Right Shop", site: "x", on: "2026-12-20", rows: withChange(ROWS, null), summary: ["One"] })); assert.ok(pdf && pdf.length > 5000); assert.equal(pdf.subarray(0, 5).toString("latin1"), "%PDF-"); });

test("3 · THE SUMMARY: a sentence with a number that is not in the report is taken out; a promise too; none left = refused", async () => {
  assert.deepEqual(strayNumbers("Score 81, up from 60.", ROWS), ["60"]); const said = (list) => world({ ask: async () => ({ data: { sentences: list }, usage: {} }) });
  let w = said(["Your website score is 81 of 100.", "You will reach 99 soon.", "We guarantee more clicks."]); assert.match((await w.job.press.summary("p")).line, /1 sentences written.*2 left out/s); assert.deepEqual(w.files.report.summary.lines, ["Your website score is 81 of 100."]); w = said(["Traffic rose 45%."]); assert.match((await w.job.press.summary("p")).refused, /not in your report/);
  const s = ruleSummary(withChange([row("A", 5), ROWS[2]], [row("A", 9)]), []); assert.deepEqual(s, ["1 of 2 kinds of numbers have been measured.", "Lower: A: 5 (-4).", "Nothing the app watches got worse since the check before."]);
});

test("4 · EVERY WEEK: due only when turned on and seven days passed; the sheet is safe to open", async () => {
  const w = world(); assert.equal(w.job.due("p"), false); await w.job.press.weekly("p"); assert.equal(w.job.due("p"), true); await w.job.press.make("p", {}); assert.equal(w.job.due("p"), false); w.set("2026-12-26"); assert.equal(w.job.due("p"), false); w.set("2026-12-27"); assert.equal(w.job.due("p"), true);
  const c = csvOfRows([row('=HYPERLINK("x")', "1,200"), row("B", -3)]); assert.match(c, /"'=HYPERLINK\(""x""\)","1,200"/); assert.match(c, /\r\nB,-3,/);
});

test("5 · AN ASSISTANT may read five things and nothing else; a secret never leaves; only this computer is answered", async () => {
  const read = { products: () => [{ id: "a", name: "A" }], numbers: () => ROWS, issues: () => [{ what: "key sk-ant-abcdefghijk failed" }], keywords: (i, n) => [n], ai: () => [] }, ask = (method, params, id = 1) => answerMcp({ jsonrpc: "2.0", id, method, params }, { read, version: "1" }), call = (name, args) => ask("tools/call", { name, arguments: args }).result;
  assert.equal(ask("initialize").result.serverInfo.name, "almivisibility"); assert.equal(answerMcp({ jsonrpc: "2.0", method: "notifications/initialized" }, { read }), null); assert.deepEqual(ask("tools/list").result.tools.map((t) => t.name), TOOLS.map((t) => t.name)); assert.ok(TOOLS.every((t) => t.annotations.readOnlyHint && /^(list|get)_/.test(t.name)));
  assert.deepEqual(JSON.parse(call("get_numbers", { product: "a" }).content[0].text), ROWS); assert.equal(call("get_numbers", { product: "../x" }).isError, true); assert.equal(call("get_issues", { product: "a" }).content[0].text.includes("sk-ant"), false); assert.equal(ask("tools/call", { name: "delete_all" }).error.code, -32602); assert.equal(ask("resources/list").error.code, -32601); assert.equal(answerMcp(null, { read }).error.code, -32600);
  assert.deepEqual(["127.0.0.1:5", "localhost", "evil.example:5", "127.0.0.1.evil.example", undefined].map(localHost), [true, true, false, false, false]);
  const w = world(); assert.ok(!w.job.view("p").sections.some((s) => /assistant/.test(s.title))); await w.job.press.assistant("p"); assert.ok(w.job.view("p").sections.some((s) => /may read/.test(s.title)));
});
