/**
 * 26 Dec 2026 (owner: "the Autopilot server still has its Claude key and GitHub tokens refused — fix it"): the click on Review first reaches our
 * server; a key its own service refuses is never sent or kept; the runner can say which saved keys are good (read only) and can run one whole
 * cycle that sends nothing. The real app and the real server code; every service is a stand-in on this computer. No real key.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generateKeyPairSync } from "node:crypto";
import { apHandle, apMemoryStore, productKey, seal, open, sealKey } from "../site/autopilot-server.mjs";
import { lookOnly } from "../desktop/autopilot-runner.mjs";
import { drySteps, dryKeys, STEPS } from "../desktop/autopilot.mjs";
import { checksOf } from "../desktop/go-live.mjs";
import { encode, packFiles } from "../desktop/autopilot-sync.mjs";
import { serverKeyBar, refusedLine } from "../desktop/ai-key.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), ".."), RK = "runner-key-for-tests-only-0123456789", ENV = { CRON_SECRET: "cron-secret-for-tests-only", AUTOPILOT_RUNNER_KEY: RK }, ACC = "acct-w1";
const GOOD_AI = "sk-fake-good-w1", GOOD_GH = "ghfake-good-w1-token";
const listen = (h) => new Promise((ok) => { const s = createServer((q, r) => { const b = []; q.on("data", (c) => b.push(c)); q.on("end", () => h(q, r, Buffer.concat(b))); }); s.listen(0, "127.0.0.1", () => ok({ s, url: `http://127.0.0.1:${s.address().port}` })); });
const json = (r, code, o, h = {}) => { r.writeHead(code, { "content-type": "application/json", ...h }); r.end(JSON.stringify(o)); };
const shut = (xs) => { for (const x of xs) { x.s.closeAllConnections?.(); x.s.close(); } };

async function world() {
  const asked = { gh: [], ai: [] }, store = apMemoryStore();
  const AI = await listen((q, r) => { asked.ai.push(q.url); const ok = q.headers["x-api-key"] === GOOD_AI; json(r, ok ? 200 : 401, ok ? { data: [], content: [{ type: "text", text: "{}" }], usage: {} } : { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }); });
  const GH = await listen((q, r) => {
    asked.gh.push(`${q.method} ${q.url}`); if (q.headers.authorization !== `Bearer ${GOOD_GH}`) return json(r, 401, { message: "Bad credentials" });
    if (q.method === "POST") return json(r, 422, { message: "Validation Failed" }); json(r, 200, { name: "main" }, { "x-oauth-scopes": "repo, workflow", "github-authentication-token-expiration": "2027-06-30 00:00:00 UTC" });
  });
  const SRV = await listen(async (q, r, raw) => { const u = new URL(q.url, "http://x"), o = await apHandle({ method: q.method, path: u.pathname, query: u.searchParams, raw, headers: q.headers, env: ENV, store, lic: { ok: true, account: ACC } }); if (!o) return json(r, 404, {}); r.writeHead(o.status, { "content-type": o.bytes ? "application/octet-stream" : "application/json", ...(o.headers ?? {}) }); r.end(o.bytes ?? JSON.stringify(o.json)); });
  const SITE = await listen((q, r) => { r.writeHead(q.url === "/" ? 200 : 404, { "content-type": "text/html" }); r.end("<!doctype html><title>ExamApp</title><h1>ExamApp</h1>"); });
  return { asked, store, AI, GH, SRV, SITE, all: [AI, GH, SRV, SITE] };
}
/** the real app on an empty folder, one GitHub product, against the stand-ins */
async function inApp(fn, { fault = null } = {}) {
  const w = await world(), dir = mkdtempSync(join(tmpdir(), "w1-app-")), kp = generateKeyPairSync("ed25519"); writeFileSync(join(dir, "licence-public.pem"), kp.publicKey.export({ type: "spki", format: "pem" }));
  const { makeOwnerLicence } = await import("../services/licence/service.mjs"), owner = makeOwnerLicence({ privateKeyPem: kp.privateKey.export({ type: "pkcs8", format: "pem" }), now: Date.now() });
  const cfg = { testSecretsInMemory: true, testAiKeyCheck: true, testAllowLocalSites: true, testOffline: true, keysDir: dir, licenceUrl: "http://127.0.0.1:9/", updateChannelUrl: "http://127.0.0.1:9/", autopilotServerUrl: w.SRV.url, aiApiBase: w.AI.url, testPublishBase: w.GH.url, toasts: false };
  writeFileSync(join(dir, "config.json"), JSON.stringify({ ...cfg, owner }));
  const p = spawn(process.execPath, ["--import", pathToFileURL(join(REPO, "test", "helpers", "rr474b-fault.mjs")).href, join(REPO, "desktop", "main.mjs"), `--data=${dir}`], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true, env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/_API_KEY$|_TOKEN$|PASSWORD/.test(k))), RR474B_FAULT: fault ? JSON.stringify(fault) : "" } });
  let said = ""; p.stderr.on("data", (d) => { said = (said + d).slice(-2000); });
  try {
    for (let i = 0; i < 300 && !existsSync(join(dir, "run.json")); i++) await new Promise((r) => setTimeout(r, 100)); assert.ok(existsSync(join(dir, "run.json")), `the app did not start: ${said}`);
    const url = `http://127.0.0.1:${JSON.parse(readFileSync(join(dir, "run.json"), "utf8")).port}`, post = (x, o) => fetch(url + x, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) }).then((r) => r.json());
    const id = (await post("/api/products", { name: "ExamApp", site: w.SITE.url, goal: { grow: "website", hasWebsite: true } })).product?.id; assert.ok(id, said);
    await post(`/api/products/${id}/setup`, { id: "aiConnection", value: { provider: "anthropic" } });
    writeFileSync(join(dir, "products", id, "publish.json"), JSON.stringify({ kind: "github", repo: "o/r", branch: "visibility-pages", folder: "visibility-pages", site: w.SITE.url }));
    { const f = join(dir, "products", id, "state.json"), s = JSON.parse(readFileSync(f, "utf8")); s.started = true; s.setup.product = { ...(s.setup.product ?? {}), name: "ExamApp", site: w.SITE.url, what: "Pet insurance.", subject: "Pet Insurance", cta: { label: "Try it", href: `${w.SITE.url}/signup` } }; writeFileSync(f, JSON.stringify(s)); }
    return await fn({ ...w, dir, id, post, cfg, row: () => w.store.get(productKey(ACC, id)) });
  } finally { p.kill(); shut(w.all); await new Promise((r) => setTimeout(r, 200)); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
}
const kept = async (row) => JSON.parse(open(sealKey(ENV), (await row()).secrets).toString("utf8"));

const modes = (x) => inApp(async ({ id, post, row }) => {
  const A = `/api/products/${id}/autopilot`; await post(A, { mode: "autopilot" }); const on = await post(`${A}/server`, { on: true, keys: {} }); assert.equal(on.ok, true, on.why); assert.equal((await row()).mode, "autopilot");
  assert.equal((await post(A, { mode: "review" })).ok, true); assert.equal((await row()).mode, "review", "Review first did not reach our server");
  const again = await post(`${A}/server`, { on: true, keys: {} }); assert.equal((await row()).mode, "review", "saving keys turned Go live back on at our server"); assert.match(again.line, /Review first is chosen, so it runs nothing by itself/);
  await post(A, { mode: "autopilot" }); assert.equal((await row()).mode, "autopilot");
}, x);
const refusals = (x) => inApp(async ({ id, post, row, asked }) => {
  const S = `/api/products/${id}/autopilot/server`; const first = await post(S, { on: true, keys: { ANTHROPIC_API_KEY: ` ${GOOD_AI} `, GITHUB_TOKEN: GOOD_GH } }); assert.equal(first.ok, true, first.why); assert.match(first.line, /^AI key: OK\. GitHub token: OK\. /);
  const ai = await post(S, { on: true, keys: { ANTHROPIC_API_KEY: "sk-fake-old-w1" } }); assert.equal(ai.ok, false, "a refused AI key was kept"); assert.match(ai.why, /Nothing was saved: Anthropic refused this AI key/);
  const gh = await post(S, { on: true, keys: { GITHUB_TOKEN: "ghfake-old-w1-token" } }); assert.equal(gh.ok, false, "a refused GitHub token was kept"); assert.match(gh.why, /Nothing was saved\. GitHub token: GitHub does not accept this token/);
  assert.deepEqual(await kept(row), { ANTHROPIC_API_KEY: GOOD_AI, GITHUB_TOKEN: GOOD_GH }); assert.ok(![first, ai, gh].some((r) => /sk-fake|ghfake/.test(JSON.stringify(r))), "a key came back in an answer"); assert.ok(asked.gh.length > 0);
}, x);
const APP = { timeout: 180000 }, red = async (fn, reason) => assert.rejects(fn, (e) => { assert.match(String(e.message), reason); return true; });

test("IN THE APP · Review first and Go live reach our server at once; saving keys never turns Go live on", APP, () => modes());
test("IN THE APP · RED: the click that stays in the app", APP, () => red(() => modes({ fault: { file: "/desktop/main.mjs", from: "st.server?.on === true ? await autopilotServer(id, { mode })", to: "false ? await autopilotServer(id, { mode })" } }), /Review first did not reach our server/));
test("IN THE APP · RED: saving keys sends 'autopilot' whatever was chosen (as it was)", APP, () => red(() => modes({ fault: { file: "/desktop/main.mjs", from: "{ mode: st.mode } : body.mode", to: "{ mode: \"autopilot\" } : body.mode" } }), /saving keys turned Go live back on/));
test("IN THE APP · a key its own service refuses is not sent; the good ones before it stay; no key in any answer", APP, () => refusals());
test("IN THE APP · RED: keys kept without a try", APP, () => red(() => refusals({ fault: { file: "/desktop/main.mjs", from: "if (tried.refused) {", to: "if (false) {" } }), /a refused AI key was kept/));

test("--keys: OK or refused, scopes and expiry; no key, name or repository in the log; nothing leased or changed", async () => {
  const w = await world(); try {
    const put = (product, keys) => w.store.put({ key: productKey(ACC, product), account: ACC, product, mode: "review", version: 1, chunks: 1, size: 1, secrets: seal(sealKey(ENV), Buffer.from(JSON.stringify(keys))), names: Object.keys(keys) }).then(() => w.store.putChunk(productKey(ACC, product), 1, 0, seal(sealKey(ENV), encode({ [`products/${product}/publish.json`]: JSON.stringify({ kind: "github", repo: "o/secretrepo", branch: "visibility-pages", folder: "visibility-pages", site: "https://x.example" }) }))));
    await put("goodone", { ANTHROPIC_API_KEY: GOOD_AI, GITHUB_TOKEN: GOOD_GH }); await put("oldone", { ANTHROPIC_API_KEY: "sk-fake-old-w1", GITHUB_TOKEN: "ghfake-old-w1-token" });
    const before = JSON.stringify(await w.store.all()), log = [], out = await lookOnly({ server: w.SRV.url, runnerKey: RK, log: (l) => log.push(l), bases: { ai: w.AI.url, gh: w.GH.url } }), T = log.join("\n");
    const of = (p) => out.find((x) => x.key === productKey(ACC, p)); assert.equal(of("goodone").ok, true, T); assert.equal(of("oldone").ok, false);
    assert.match(T, /\(review\): AI key OK \| GitHub token OK; contents write: yes; pull requests write: yes; scopes: repo, workflow; expires 2027-06-30/); assert.match(T, /AI key REFUSED \(401\) \| GitHub token REFUSED \(token 401\)/);
    assert.ok(!/sk-fake|ghfake|secretrepo|goodone|oldone/.test(T), `the public log says too much: ${T}`); assert.equal(JSON.stringify(await w.store.all()), before);
    assert.equal((await lookOnly({ server: w.SRV.url, runnerKey: "x".repeat(36), log: () => {} }))[0].ok, false, "a wrong runner key is refused");
  } finally { shut(w.all); }
});

test("--dry, THE REAL APP, Review first: all ten steps, the AI key asked, GitHub never called, the server's copy unchanged; a refused key is said", APP, () => inApp(async ({ id, dir, store, asked, SRV, cfg }) => {
  const key = productKey(ACC, id), put = (ai) => store.put({ key, account: ACC, product: id, mode: "review", version: 1, chunks: 1, size: 1, secrets: seal(sealKey(ENV), Buffer.from(JSON.stringify({ ANTHROPIC_API_KEY: ai, GITHUB_TOKEN: GOOD_GH }))), names: [] });
  await put(GOOD_AI); await store.putChunk(key, 1, 0, seal(sealKey(ENV), encode(packFiles(dir, id)))); asked.gh.length = 0; asked.ai.length = 0;
  const log = [], go = () => lookOnly({ server: SRV.url, runnerKey: RK, dry: key.slice(0, 6), log: (l) => log.push(l), pollMs: 300, maxMs: 120000, extraConfig: { ...cfg, testSecretsInMemory: false } });
  const [r] = await go(); assert.equal(r.ok, true, log.join("\n")); assert.deepEqual(r.cycle.steps.map((s) => s.key), STEPS.map((s) => s.key)); assert.equal(r.cycle.mode, "review"); assert.equal(r.cycle.usd, 0);
  for (const k of ["gate", "goLive", "engines", "links"]) assert.equal(r.cycle.steps.find((s) => s.key === k).line, "Dry run: nothing was sent.", k);
  assert.ok(asked.ai.some((u) => u.includes("/v1/models")), "the AI key was not asked about"); assert.deepEqual(asked.gh, [], "the dry cycle called GitHub"); assert.equal((await store.get(key)).version, 1); assert.equal((await store.get(key)).lease_until ?? null, null);
  await put("sk-fake-old-w1"); const [bad] = await go(); assert.equal(bad.ok, false); assert.match(log.at(-1), /did NOT reach the end \(the AI key was refused\)/);
}));
test("the dry parts by themselves: no step that sends is left, and no key but the AI's can be read or written", async () => {
  let sent = 0; const real = Object.fromEntries(STEPS.map((s) => [s.key, async () => { sent++; return { ok: true }; }])), d = drySteps(real); for (const k of ["gate", "goLive", "engines", "links"]) await d[k](); assert.equal(sent, 0); await d.answers(); assert.equal(sent, 1);
  const K = dryKeys({ available: true, where: "x", get: (n) => `value of ${n}`, sources: (n) => [n], status: () => ({ saved: true }), set: () => assert.fail("written"), remove: () => assert.fail("removed") }, ["ANTHROPIC_API_KEY"]);
  assert.equal(K.get("GITHUB_TOKEN_X"), null); assert.equal(K.status("GITHUB_TOKEN_X").saved, false); assert.deepEqual(K.sources("DATAFORSEO_LOGIN"), []); assert.equal(K.get("ANTHROPIC_API_KEY"), "value of ANTHROPIC_API_KEY"); assert.equal(K.set("A", "b").ok, false); K.remove("A");
});
test("go-live: a check list GitHub refuses to show is not green", async () => {
  const gh = (runs, st) => ({ get: async (p) => (p.includes("/check-runs") ? runs : st) }), ok = (j) => ({ ok: true, status: 200, j }), no = { ok: false, status: 403, j: { message: "Resource not accessible by personal access token" } };
  assert.equal((await checksOf(gh(ok({ check_runs: [{ name: "a", status: "completed", conclusion: "success" }] }), ok({ statuses: [] })), "o/r", "s")).ok, true);
  for (const [a, b, why] of [[no, ok({ statuses: [] }), /checks could not be read \(403\)/], [ok({ check_runs: [] }), no, /commit statuses could not be read \(403\)/]]) { const c = await checksOf(gh(a, b), "o/r", "s"); assert.equal(c.ok, false); assert.match(c.failed.join(), why); }
});

/* 28 Dec 2026 (owner: a new key saved, the red bar still said "was refused") */
const OLD_STOP = "2026-12-25T08:04:26.813Z", STOPPED = refusedLine("key", "runner");
const bar = (x) => inApp(async ({ id, dir, post }) => {
  const A = `/api/products/${id}/autopilot`, S = `${A}/server`, base = `http://127.0.0.1:${JSON.parse(readFileSync(join(dir, "run.json"), "utf8")).port}`, look = () => fetch(base + A).then((r) => r.json()), done = () => JSON.parse(readFileSync(join(dir, "products", id, "done.json"), "utf8")).map((d) => d.what);
  writeFileSync(join(dir, "products", id, "autopilot-runs.json"), JSON.stringify([{ on: OLD_STOP, ok: false, usd: 0, where: "runner", aiStopped: STOPPED, steps: [] }]));
  assert.equal((await look()).keyBar.line, STOPPED);
  await post(S, { on: true, keys: {} }); assert.equal((await look()).keyBar.line, STOPPED, "an empty save cleared the red line");
  await post(S, { on: true, keys: { ANTHROPIC_API_KEY: "sk-fake-old-w1" } }); assert.equal((await look()).keyBar.line, STOPPED, "a refused key cleared the red line"); assert.match(done().at(-1), /Keys for our server: Nothing was saved: Anthropic refused this AI key/, "a refused save left no trace");
  assert.equal((await post(S, { on: true, keys: { ANTHROPIC_API_KEY: GOOD_AI } })).ok, true); const k = (await look()).keyBar; assert.equal(k.line, undefined, "the red line stays after a good key was saved"); assert.match(k.saved, /Anthropic accepted the key now kept on our server/); assert.match(done().at(-1), /Keys saved on our server\. AI key: OK\./);
  await post(A, { mode: "review" }); await post(S, { on: true, keys: {} }); assert.ok((await look()).keyBar.saved, "a later save without a key brought the red line back");
  assert.ok(!/sk-fake/.test(JSON.stringify([await look(), done()])), "a key is in the app's own list");
}, x);
test("IN THE APP · the red line ends when a good key is saved, not by an empty or a refused save; every save leaves a line", APP, () => bar());
test("IN THE APP · RED: the red line repeats the last cycle for ever (as it was)", APP, () => red(() => bar({ fault: { file: "/desktop/ai-key.mjs", from: "if (!newer || ", to: "if (true || " } }), /the red line stays after a good key was saved/));
test("the red line: a later refusal, no credit and this app's own key still show", () => {
  const last = { on: OLD_STOP, where: "runner", aiStopped: STOPPED }, after = { aiKeyOn: "2026-12-27T20:00:00.000Z" };
  assert.ok(serverKeyBar({ last, server: after }).saved); assert.equal(serverKeyBar({ last: { ...last, on: "2026-12-28T07:45:00.000Z" }, server: after }).line, STOPPED, "refused again after the save");
  const credit = refusedLine("credit", "runner"); assert.equal(serverKeyBar({ last: { ...last, aiStopped: credit }, server: after }).line, credit); assert.equal(serverKeyBar({ app: "x", last, server: after }).line, "x"); assert.equal(serverKeyBar({ last: { on: OLD_STOP }, server: null }), null); assert.equal(serverKeyBar({ last, server: { on: true } }).line, STOPPED);
});
test("the box: names the product, keeps the server's answer on the screen, and sends Review first again when it is pressed already", () => {
  const ui = readFileSync(join(REPO, "desktop", "ui.html"), "utf8"); for (const w of ["data-apfor", 'esc(told?.text ?? "")', "apSaid(id, r, forWhom); await autopilotBox()", '=== "true" && !(srv && b.dataset.mode === "review")) return;', "data-apkeysaved"]) assert.ok(ui.includes(w), w); assert.ok(!ui.includes("setTimeout(autopilotBox, 1500)"), "the answer is wiped after 1.5 seconds");
});
const partly = (x) => inApp(async ({ id, post, row }) => {
  const S = `/api/products/${id}/autopilot/server`; await post(S, { on: true, keys: { ANTHROPIC_API_KEY: GOOD_AI, GITHUB_TOKEN: GOOD_GH, VERCEL_BYPASS: "v1" } });
  const r = await post(S, { on: true, keys: { ANTHROPIC_API_KEY: GOOD_AI, GITHUB_TOKEN: "ghfake-old-w1-token", VERCEL_BYPASS: "v2" } }); assert.equal(r.ok, true, "one refused key dropped the good ones typed with it"); assert.equal(r.partly, true); assert.match(r.line, /^AI key: OK\. NOT saved: GitHub token: GitHub does not accept this token/);
  assert.deepEqual(await kept(row), { ANTHROPIC_API_KEY: GOOD_AI, GITHUB_TOKEN: GOOD_GH, VERCEL_BYPASS: "v2" });
}, x);
test("IN THE APP · a refused token does not drop the good key typed with it; the good token before it stays", APP, () => partly());
test("IN THE APP · RED: one refused key drops the whole save (as it was)", APP, () => red(() => partly({ fault: { file: "/desktop/main.mjs", from: "if (bad.length && bad.length === typed.length)", to: "if (bad.length)" } }), /one refused key dropped the good ones/));
