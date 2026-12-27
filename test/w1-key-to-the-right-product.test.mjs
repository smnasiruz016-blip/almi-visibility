/**
 * 28 Dec 2026 (owner: "I saved the key in AlmiOET and it never saves"; our server's log: every save was sent for another product). The page's name and
 * the product it saves to are set together; one refused key does not drop the good one typed with it; a token without the right to open pull requests
 * is said at the save; our server can copy a good key between two products of one account, inside itself. Stand-ins only; no real key.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { apHandle, apMemoryStore, productKey, seal, open, sealKey, copyKeys, keyWorks } from "../site/autopilot-server.mjs";
import { copyBetween } from "../desktop/autopilot-runner.mjs";
import { encode } from "../desktop/autopilot-sync.mjs";
import { pullsRight } from "../desktop/publish.mjs";

const UI = readFileSync(new URL("../desktop/ui.html", import.meta.url), "utf8"), RK = "runner-key-for-tests-only-0123456789", ENV = { CRON_SECRET: "cron-secret-for-tests-only", AUTOPILOT_RUNNER_KEY: RK }, K0 = sealKey(ENV);
const AI = "sk-fake-world-w1", GH = "ghfake-world-w1", OLD = "sk-fake-old-w1", OLDGH = "ghfake-old-w1", wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* the screen's own lines, run as they stand in ui.html */
const opener = (src) => new Function("get", "work", `let P = null, S = null; ${src}; return { openProduct, loadState, at: () => ({ P, S: S?.id ?? null }), go: (p) => { P = p; } };`);
const SRC = UI.slice(UI.indexOf("let OPENED = 0;"), UI.indexOf("async function loadState()")) + UI.slice(UI.indexOf("async function loadState()")).split("\n")[0];
const AS_IT_WAS = "async function openProduct(id) { P = id; S = await get(`/api/products/${encodeURIComponent(id)}/state`); await work('Overview'); } const loadState = 0";
const twoQuickly = async (src) => { const drawn = [], slow = { oet: 60, world: 5 }, o = opener(src)(async (u) => { const id = u.split("/")[3]; await wait(slow[id]); return { id }; }, async () => { drawn.push({ ...o.at() }); }); await Promise.all([o.openProduct("oet"), o.openProduct("world")]); assert.deepEqual(o.at(), { P: "world", S: "world" }, "the page names one product and saves to another"); assert.deepEqual(drawn, [{ P: "world", S: "world" }]); };
test("two products opened quickly: the page's name and the product it saves to are the same one, the last opened", () => twoQuickly(SRC));
test("RED: as it was, the page named AlmiOET and saved to AlmiWorld", () => assert.rejects(() => twoQuickly(AS_IT_WAS), /the page names one product and saves to another/));
test("a late answer for the product before never replaces the open one", async () => { const o = opener(SRC)(async (u) => { const id = u.split("/")[3]; await wait(id === "oet" ? 40 : 1); return { id }; }, async () => {}); o.go("oet"); const late = o.loadState(); await o.openProduct("world"); await late; assert.deepEqual(o.at(), { P: "world", S: "world" }); });
test("the box: a late draw stops; its name comes from the product it saves to; no screen sets S by itself any more", () => {
  for (const w of ['if (P !== pid || $("#apbox") !== box) return;', "forWhom = A.name ?? pid;", 'for ${esc(forWhom)}</button>', "apSaid(id, r, forWhom)"]) assert.ok(UI.includes(w), w); assert.ok(!UI.includes("S = await get(`/api/products/${encodeURIComponent(P)}/state`)"), "a screen can still take a late answer");
});

/* the copy inside our server */
const listen = (h) => new Promise((ok) => { const s = createServer((q, r) => { const b = []; q.on("data", (c) => b.push(c)); q.on("end", () => h(q, r, Buffer.concat(b))); }); s.listen(0, "127.0.0.1", () => ok({ s, url: `http://127.0.0.1:${s.address().port}` })); });
/** GitHub's stand-in: which repositories the token may see, write, open pull requests in */
const services = (rights = {}) => { const asked = []; return { asked, fetchImpl: async (u, o = {}) => { const m = o.method ?? "GET", url = String(u); asked.push(`${m} ${url}`); const st = (status) => new Response("{}", { status }); if (url.includes("/v1/models")) return st(o.headers["x-api-key"] === AI ? 200 : 401); if (o.headers.authorization !== `Bearer ${GH}`) return st(401); const r = rights[/repos\/([^/]+\/[^/]+)/.exec(url)[1]] ?? []; if (m === "GET") return st(r.length ? 200 : 404); return st(r.includes(url.endsWith("/pulls") ? "pulls" : "contents") ? 422 : 403); } }; };
async function shop({ mode = "review", account = "acct-1" } = {}) {
  const store = apMemoryStore(), put = async (acc, product, keys, repo, branch, m) => { const key = productKey(acc, product); await store.put({ key, account: acc, product, mode: m, version: 1, chunks: 1, size: 1, secrets: seal(K0, Buffer.from(JSON.stringify(keys))), names: Object.keys(keys), last: { on: "2026-12-27T07:45:00.000Z", ok: false } }); await store.putChunk(key, 1, 0, seal(K0, encode({ [`products/${product}/publish.json`]: JSON.stringify({ kind: "github", repo, branch }) }))); return key; };
  const from = await put("acct-1", "world", { ANTHROPIC_API_KEY: AI, GITHUB_TOKEN: GH }, "o/world", "main", "review"), to = await put(account, "oet", { ANTHROPIC_API_KEY: OLD, GITHUB_TOKEN: OLDGH, VERCEL_BYPASS: "kept" }, "o/oet", "visibility-pages", mode);
  return { store, from, to, keys: async (k) => JSON.parse(open(K0, (await store.get(k)).secrets).toString("utf8")) };
}
const BOTH = ["ANTHROPIC_API_KEY", "GITHUB_TOKEN"], now = Date.parse("2026-12-28T00:00:00Z");
test("the copy: both good keys arrive, sealed; the other key, the mode and the first product stay; the answer holds no key", async () => {
  const w = await shop(), v = services({ "o/oet": ["contents", "pulls"] }), r = await copyKeys({ store: w.store, key0: K0, to: w.to, from: w.from, names: BOTH, now, fetchImpl: v.fetchImpl });
  assert.deepEqual(r.json, { ok: true, said: { ANTHROPIC_API_KEY: "copied, OK", GITHUB_TOKEN: "copied, OK" } }); assert.deepEqual(await w.keys(w.to), { ANTHROPIC_API_KEY: AI, GITHUB_TOKEN: GH, VERCEL_BYPASS: "kept" }); assert.deepEqual(await w.keys(w.from), { ANTHROPIC_API_KEY: AI, GITHUB_TOKEN: GH });
  const row = await w.store.get(w.to); assert.equal(row.mode, "review"); assert.equal(row.version, 1); assert.equal(row.last.aiKeyOn, new Date(now).toISOString()); assert.equal(row.last.on, "2026-12-27T07:45:00.000Z"); assert.ok(!row.secrets.includes(AI)); assert.ok(v.asked.filter((x) => x.includes("/repos/")).every((x) => x.includes("/repos/o/oet")), "the token was tried on another repository than the one it is for");
});
test("the copy: a token that lacks one right stays behind, said by name; the good AI key still arrives", async () => {
  for (const [rights, why] of [[["contents"], "no Pull requests write (403)"], [["pulls"], "no Contents write (403)"], [[], "cannot see this product's repository (404)"]]) { const w = await shop(), r = await copyKeys({ store: w.store, key0: K0, to: w.to, from: w.from, names: BOTH, now, fetchImpl: services({ "o/oet": rights }).fetchImpl }); assert.equal(r.json.ok, false); assert.equal(r.json.said.GITHUB_TOKEN, `NOT copied: ${why}`); assert.deepEqual(await w.keys(w.to), { ANTHROPIC_API_KEY: AI, GITHUB_TOKEN: OLDGH, VERCEL_BYPASS: "kept" }); }
});
test("the copy is refused: another account, Go live, a running cycle, itself, a service that does not answer; nothing changes", async () => {
  const go = async (o, change = async () => {}, f = services().fetchImpl) => { const w = await shop(o); await change(w); const before = JSON.stringify(await w.store.get(w.to)), r = await copyKeys({ store: w.store, key0: K0, to: w.to, from: w.from, names: ["ANTHROPIC_API_KEY"], now, fetchImpl: f }); assert.equal(JSON.stringify(await w.store.get(w.to)), before, "a refused copy changed the product"); return r; };
  assert.equal((await go({ account: "acct-2" })).status, 404); assert.equal((await go({ mode: "autopilot" })).status, 409); assert.equal((await go({}, async (w) => w.store.put({ ...(await w.store.get(w.to)), lease_until: "2026-12-28T03:00:00Z" }))).status, 423); assert.equal((await go({}, async (w) => { w.from = w.to; })).status, 404);
  assert.match((await go({}, undefined, async () => { throw new Error("down"); })).json.said.ANTHROPIC_API_KEY, /NOT copied: refused \(no answer\)/);
  assert.equal((await keyWorks({ name: "GITHUB_TOKEN", key: GH, target: { kind: "wordpress" }, fetchImpl: services().fetchImpl })).ok, false);
});
test("the runner passes the order on: only with its own key, only two names, a public log with no key, name or repository", async () => {
  const w = await shop(), v = services({ "o/oet": ["contents", "pulls"] }), seen = [];
  const SRV = await listen(async (q, r, raw) => { const u = new URL(q.url, "http://x"), o = await apHandle({ method: q.method, path: u.pathname, query: u.searchParams, raw, headers: q.headers, env: ENV, store: w.store, lic: null, fetchImpl: v.fetchImpl }); r.writeHead(o.status, { "content-type": "application/json" }); const t = JSON.stringify(o.json); seen.push(t); r.end(t); });
  try {
    const log = [], c = (o) => copyBetween({ server: SRV.url, runnerKey: RK, from: w.from.slice(0, 6), to: [w.to.slice(0, 6)], names: BOTH, log: (l) => log.push(l), ...o });
    assert.equal((await c({ runnerKey: "x".repeat(36) }))[0].ok, false); assert.equal((await w.keys(w.to)).ANTHROPIC_API_KEY, OLD); assert.equal((await c({ names: ["VERCEL_BYPASS"] }))[0].ok, false); assert.equal((await c({ to: ["zzzzzz"] }))[0].ok, false);
    assert.equal((await c({}))[0].ok, true, log.join("\n")); assert.equal((await w.keys(w.to)).ANTHROPIC_API_KEY, AI); assert.match(log.at(-1), /^[0-9a-f]{6} to [0-9a-f]{6}: AI key copied, OK \| GitHub token copied, OK$/);
    assert.ok(!/sk-fake|ghfake|o\/oet|world|kept/.test(log.join() + seen.filter((x) => !x.includes('"list"')).join()), "a key or a name left the server");
  } finally { SRV.s.closeAllConnections?.(); SRV.s.close(); }
});
test("the right to open pull requests: yes, no, not known", async () => { const f = (s) => async () => { if (!s) throw new Error("down"); return new Response("{}", { status: s }); }, t = { repo: "o/r" }; for (const [s, want] of [[422, true], [403, false], [404, false], [500, null], [0, null]]) assert.equal(await pullsRight({ target: t, key: "k", fetchImpl: f(s) }), want); });
