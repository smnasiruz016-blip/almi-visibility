/**
 * RR-474c (owner, 20 Dec): ONE GITHUB TOKEN FOR ALL PRODUCTS. A product with no token of its own uses the shared one; a refused own token gives
 * way to the shared one, and the app says so; no token is ever shown or written. Every gate is seen RED on an injected fault, for its own
 * reason, then GREEN. All tokens here are made up; nothing leaves this computer.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generateKeyPairSync } from "node:crypto";
import { keyStore, memoryBackend } from "../desktop/secrets.mjs";
import { testGithubConnection, publishDraft } from "../desktop/publish.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), ".."), read = (f) => readFileSync(join(REPO, f), "utf8");
const once = (t, a, b) => { assert.equal(t.split(a).length, 2, `fault anchor not found once: ${a}`); return t.replace(a, () => b); };
const faulted = (a, b) => import(`data:text/javascript;base64,${Buffer.from(once(read("desktop/github-token.mjs"), a, b)).toString("base64")}`);
const red = async (fn, reason) => { await assert.rejects(async () => fn(), (e) => { assert.match(String(e.message), reason); return true; }); };

const SHARED = "fake-shared-tok-rr474c-AAAA", OWN = "fake-own-good-tok-rr474c-BBBB", EXPIRED = "fake-own-expired-tok-rr474c-CCCC", READONLY = "fake-own-readonly-tok-rr474c-DDDD", BLIND = "fake-own-blind-tok-rr474c-EEEE", LIMITED = "fake-own-limited-tok-rr474c-FFFF", ALL = [SHARED, OWN, EXPIRED, READONLY, BLIND, LIMITED];
/** GitHub as it answers each kind of token: what comes back, and what was asked with which */
function github() {
  const kinds = { [SHARED]: "write", [OWN]: "write", [READONLY]: "read", [BLIND]: "blind", [LIMITED]: "rate" }, calls = [], files = new Set();
  const answer = (m, path, auth, body) => {
    const token = String(auth ?? "").replace(/^Bearer /, ""), kind = kinds[token], p = path.split("?")[0]; calls.push({ m, p, token });
    if (!kind) return [401, { message: "Bad credentials" }]; if (p === "/user") return [200, { login: "o" }]; if (kind === "rate") return [403, { message: "API rate limit exceeded for this token" }];
    const r = /^\/repos\/(o\/[^/]+)(\/.*)?$/.exec(p); if (!r || kind === "blind") return [404, { message: "Not Found" }]; const rest = r[2] ?? "";
    if (m === "GET") { if (!rest) return [200, { full_name: r[1] }]; if (rest === "/branches/main") return [200, { name: "main", protected: false }]; if (rest.startsWith("/git/ref/")) return [200, { object: { sha: "c0" } }]; return [404, { message: "Not Found" }]; }
    if (kind === "read") return [403, { message: "Resource not accessible by personal access token" }];
    if (m === "POST" && rest === "/git/refs") return [422, { message: "Object does not exist" }]; if (m === "PUT") { files.add(`${r[1]} ${rest}`); return [201, { content: { sha: "s1" } }]; }
    return [404, { message: "Not Found" }];
  };
  return { calls, files, kinds, answer, fetch: async (u, i = {}) => { const [s, j] = answer(i.method ?? "GET", new URL(u).pathname, new Headers(i.headers).get("authorization"), i.body); return new Response(JSON.stringify(j), { status: s, headers: { "content-type": "application/json" } }); } };
}
const BASE = "http://127.0.0.1:9", T = (repo) => ({ kind: "github", repo, branch: "main", folder: "pages", site: "https://site.example" });
const setup = (M, { own = null, shared = SHARED, saved = [] } = {}) => {
  const g = github(), kept = { rows: saved }, GH = M.sharedGithubKeys({ keys: keyStore({ backend: memoryBackend(), env: {} }), fetchImpl: g.fetch, bases: [BASE], load: () => kept.rows, save: (x) => { kept.rows = x; } });
  if (shared) GH.keys.set(M.SHARED_GITHUB, shared); if (own) GH.keys.set("GITHUB_TOKEN_A", own);
  return { g, GH, kept, testIt: (n = "A") => testGithubConnection({ target: T(`o/${n.toLowerCase()}`), key: GH.keys.get(`GITHUB_TOKEN_${n}`), testBase: BASE, allowLocal: true, fetchImpl: GH.fetch }) };
};

const passesWithoutPaste = async (M) => {
  const { GH, g, testIt } = setup(M); for (const n of ["A", "B", "C"]) { const r = await testIt(n); assert.equal(r.ok, true, `product ${n} needed a paste of its own: ${r.line}`); assert.equal(GH.uses(`GITHUB_TOKEN_${n}`), "shared"); assert.equal(GH.keys.status(`GITHUB_TOKEN_${n}`).ends, null); }
  assert.ok(g.calls.every((c) => c.token === SHARED));
};
const ownFirst = async (M) => { const { GH, g, testIt } = setup(M, { own: OWN }); assert.equal((await testIt()).ok, true); assert.ok(g.calls.length && g.calls.every((c) => c.token === OWN), "a product's own good token was not the one used"); assert.equal(GH.uses("GITHUB_TOKEN_A"), "own"); };
const fallsBack = async (M) => {
  for (const [own, why] of [[EXPIRED, "expired"], [READONLY, "no right to write"], [BLIND, "cannot see the repository"]]) {
    const { GH, g, kept, testIt } = setup(M, { own }), r = await testIt(); assert.equal(r.ok, true, `${why}: the shared token did not stand in: ${r.line}`); assert.equal(GH.uses("GITHUB_TOKEN_A"), "own-refused", `${why}: the switch was not known`);
    const kept1 = JSON.stringify(kept.rows); assert.match(kept1, /GITHUB_TOKEN_A/); for (const t of ALL) assert.ok(!kept1.includes(t), "a token was kept in a file");
    /* known now: the refused one is not sent again, and a real page is written with the shared one */
    const n = g.calls.length, p = await publishDraft({ draft: { url: "https://site.example/page-1", title: "P", html: "<html><head><title>P</title></head><body><main>page</main></body></html>", readyAsDraft: true }, target: T("o/a"), key: GH.keys.get("GITHUB_TOKEN_A"), testBase: BASE, allowLocal: true, fetchImpl: GH.fetch });
    assert.equal(p.ok, true, p.why); assert.equal(g.files.size, 1); assert.ok(g.calls.slice(n).every((c) => c.token === SHARED), "a refused token was sent again");
    /* a new own token is used again at once */
    GH.keys.set("GITHUB_TOKEN_A", OWN); assert.equal(GH.uses("GITHUB_TOKEN_A"), "own"); assert.equal(GH.keys.get("GITHUB_TOKEN_A"), OWN);
  }
};
test("a product with no token of its own uses the shared one; its own good one comes first; RED on two faults", async () => {
  const M = await import("../desktop/github-token.mjs"); await passesWithoutPaste(M); await ownFirst(M);
  const a = await faulted("if (!own) return shared();", "if (!own) return null;"); await red(() => passesWithoutPaste(a), /product A needed a paste of its own: No token is saved/);
  const b = await faulted("return refused.has(name) ? shared() ?? own : own;", "return shared() ?? own;"); await red(() => ownFirst(b), /own good token was not the one used/);
});
test("a refused own token (expired, no right, cannot see the repository) gives way to the shared one, once and for all; RED on three faults", async () => {
  await fallsBack(await import("../desktop/github-token.mjs"));
  const a = await faulted("refuse(name); return again;", "return r;"); await red(() => fallsBack(a), /expired: the shared token did not stand in/);
  const b = await faulted("refuse(name); return again;", "return again;"); await red(() => fallsBack(b), /expired: the switch was not known/);
  const c = await faulted("if (own?.status !== 404) return r;", "return r;"); await red(() => fallsBack(c), /cannot see the repository: the shared token did not stand in/);
});
test("what is NOT a refusal: a speed limit, a missing file, another site; and a shared token that does no better leaves the first answer", async () => {
  const M = await import("../desktop/github-token.mjs"), H = (t) => ({ headers: { authorization: `Bearer ${t}` } });
  { const { GH, g } = setup(M, { own: LIMITED }); assert.equal((await GH.fetch(`${BASE}/repos/o/a`, H(GH.keys.get("GITHUB_TOKEN_A")))).status, 403); assert.equal(g.calls.length, 1); assert.equal(GH.uses("GITHUB_TOKEN_A"), "own"); }
  { const { GH, g } = setup(M, { own: OWN }), k = GH.keys.get("GITHUB_TOKEN_A"); for (let i = 0; i < 3; i++) assert.equal((await GH.fetch(`${BASE}/repos/o/a/contents/none-${i}`, H(k))).status, 404); assert.equal(g.calls.length, 4, "a missing file was asked about with both tokens"); assert.ok(g.calls.every((c) => c.token === OWN)); assert.equal(GH.uses("GITHUB_TOKEN_A"), "own"); }
  { const { GH, g } = setup(M, { own: EXPIRED }), k = GH.keys.get("GITHUB_TOKEN_A"); await GH.fetch("https://elsewhere.test/repos/o/a", H(k)); assert.ok(g.calls.every((c) => c.token === EXPIRED), "the shared token went to another site"); }
  { const { GH } = setup(M, { own: EXPIRED, shared: BLIND }), r = await GH.fetch(`${BASE}/repos/o/a`, H(GH.keys.get("GITHUB_TOKEN_A"))); assert.equal(r.status, 401); assert.equal(GH.uses("GITHUB_TOKEN_A"), "own"); }
  { const { GH, testIt } = setup(M, { own: EXPIRED, shared: null }); assert.equal((await testIt()).ok, false); assert.equal(GH.uses("GITHUB_TOKEN_A"), "own"); }
  { const { GH } = setup(M, { saved: [{ name: "GITHUB_TOKEN_A", on: "2026-12-20T00:00:00Z" }], own: null }); assert.equal(GH.uses("GITHUB_TOKEN_A"), "shared"); }
});

/* ── the real app, with a stand-in for GitHub ── */
/* Node 24.15.0 aborts inside its own network code now and then on the owner's machine (0xC0000409, RR-372): that exit alone, and only once, starts over */
const inApp = (fn, fault) => inAppOnce(fn, fault).catch((e) => { if (/the app ended \(3221226505\)/.test(e.message)) return inAppOnce(fn, fault); throw e; });
async function inAppOnce(fn, fault = null) {
  const dir = mkdtempSync(join(tmpdir(), "rr474c-app-")), kp = generateKeyPairSync("ed25519"); writeFileSync(join(dir, "licence-public.pem"), kp.publicKey.export({ type: "spki", format: "pem" }));
  const listen = (h) => new Promise((ok, no) => { const s = createServer(h); s.once("error", no); s.listen(0, "127.0.0.1", () => ok({ s, url: `http://127.0.0.1:${s.address().port}` })); }), g = github();
  const G = await listen((q, r) => { let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => { const [s, j] = g.answer(q.method, q.url, q.headers.authorization, b); r.writeHead(s, { "content-type": "application/json" }); r.end(JSON.stringify(j)); }); }), C = await listen((q, r) => { r.setHeader("content-type", "text/html"); r.end("<!doctype html><title>ExamApp</title><h1>ExamApp</h1>"); });
  const { makeOwnerLicence } = await import("../services/licence/service.mjs");
  writeFileSync(join(dir, "config.json"), JSON.stringify({ testSecretsInMemory: true, testAllowLocalSites: true, testOffline: true, testPublishBase: G.url, keysDir: dir, weeklyFirstMs: 2147483647, autopilotFirstMs: 2147483647, owner: makeOwnerLicence({ privateKeyPem: kp.privateKey.export({ type: "pkcs8", format: "pem" }), now: Date.now() }), licenceUrl: "http://127.0.0.1:9/", updateChannelUrl: "http://127.0.0.1:9/" }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/_API_KEY$|_TOKEN$|PASSWORD|_LOGIN$/.test(k)));
  const p = spawn(process.execPath, ["--import", pathToFileURL(join(REPO, "test", "helpers", "rr474b-fault.mjs")).href, join(REPO, "desktop", "main.mjs"), `--data=${dir}`], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: { ...env, ...(fault ? { RR474B_FAULT: JSON.stringify(fault) } : {}) } });
  let said = ""; for (const s of [p.stdout, p.stderr]) s.on("data", (d) => { said += d; });
  try {
    for (let i = 0; i < 300 && !existsSync(join(dir, "run.json")) && p.exitCode === null; i++) await new Promise((r) => setTimeout(r, 100)); assert.ok(existsSync(join(dir, "run.json")), "the app did not start");
    const url = `http://127.0.0.1:${JSON.parse(readFileSync(join(dir, "run.json"), "utf8")).port}`, heard = [];
    const call = async (path, o) => { const r = await fetch(url + path, o ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) } : {}), t = await r.text(); heard.push(t); return JSON.parse(t); };
    const ids = []; for (const n of ["Alpha", "Beta", "Gamma"]) { const r = await call("/api/products", { name: n, site: n === "Alpha" ? C.url : "", goal: { grow: "website", hasWebsite: n === "Alpha" } }); assert.ok(r.product?.id, JSON.stringify(r)); ids.push(r.product.id); }
    const out = await fn({ dir, call, ids, g, heard, site: C.url });
    /* never shown, never logged */
    for (const t of ALL) { assert.ok(!said.includes(t) && !heard.some((h) => h.includes(t) || h.includes(t.slice(-4))), "a token (or its ending) was shown"); }
    const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = join(d, e.name); if (e.isDirectory()) walk(f); else { const x = readFileSync(f, "latin1"); for (const t of ALL) assert.ok(!x.includes(t), `a token was written to ${e.name}`); } } }; walk(dir);
    return out;
  } catch (e) { await new Promise((r) => setTimeout(r, 300)); if (p.exitCode !== null || p.signalCode) throw new Error(`${e.message} | the app ended (${p.exitCode ?? p.signalCode}): ${said.slice(-1500)}`); throw e; }
  finally { const gone = new Promise((r) => (p.exitCode !== null || p.signalCode ? r() : p.once("exit", r))); p.kill(); await gone; for (const x of [G, C]) { x.s.closeAllConnections?.(); x.s.close(); } rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
}
const story = (fault) => inApp(async ({ call, ids, g, site }) => {
  const [a, b] = ids, conn = (i, key = "") => call(`/api/products/${ids[i]}/publish/connect`, { kind: "github", repo: `o/${ids[i]}`, branch: "main", folder: "pages", site, key }), tested = (id) => call(`/api/products/${id}/publish/test`, {});
  assert.match((await conn(0)).refused, /save one for all products in App settings/);
  assert.match((await call("/api/github-token", { token: EXPIRED })).refused, /does not accept this token, so it was not saved/); assert.equal((await call("/api/github-token")).saved, false);
  const s = await call("/api/github-token", { token: SHARED }); assert.equal(s.ok, true, s.refused); assert.equal(s.saved, true);
  for (const i of [0, 1, 2]) { const c = await conn(i); assert.ok(c.ok, `product ${i} asked for a paste: ${c.refused}`); assert.match(c.line, /uses your shared GitHub token/); }
  for (const id of ids) { const t = await tested(id); assert.equal(t.ok, true, `${id} needed a paste of its own: ${t.line}`); assert.equal(t.uses, "shared"); }
  /* a token set for one product, refused by GitHub: the shared one stands in, and it is said */
  assert.match((await conn(1, EXPIRED)).line, /new key is saved/); const t = await tested(b); assert.equal(t.ok, true, `the shared token did not stand in: ${t.line}`);
  const SAID = "Beta's own GitHub token was refused by GitHub, so the app used your shared GitHub token instead."; assert.ok(t.rows.some((r) => r.line === SAID), "the switch went unsaid"); assert.ok((await call(`/api/products/${b}/publish`)).tokenNote?.startsWith(SAID)); assert.equal((await call("/api/github-token")).products.find((p) => p.id === b).uses, "own-refused");
  /* a good token of its own is used; "Use the shared token" removes it; the others never changed */
  await conn(1, OWN); const n = g.calls.length; assert.equal((await tested(b)).uses, "own"); assert.ok(g.calls.slice(n).every((c) => c.token === OWN)); assert.equal((await call(`/api/products/${b}/publish`)).tokenNote, null);
  assert.equal((await call(`/api/products/${b}/publish/use-shared`, {})).ok, true); assert.equal((await tested(b)).uses, "shared"); assert.equal((await tested(a)).uses, "shared");
  assert.equal((await call("/api/github-token", { remove: true })).saved, false); assert.match((await tested(a)).line, /No token is saved\. Paste one for all products in App settings/);
}, fault);
const APP = { timeout: 180000 };
test("IN THE APP · pasted once, every product's Test connection passes; a refused own token is replaced by the shared one and it is said; no token shown or written", APP, () => story());
test("IN THE APP · RED: without the shared token handed to a product", APP, () => red(() => story({ file: "/desktop/github-token.mjs", from: "if (!own) return shared();", to: "if (!own) return null;" }), /needed a paste of its own/));
test("IN THE APP · RED: a refused own token without the second ask", APP, () => red(() => story({ file: "/desktop/main.mjs", from: "const KEYS = GH.keys; globalThis.fetch = GH.fetch;", to: "const KEYS = GH.keys;" }), /the shared token did not stand in/));
test("IN THE APP · RED: the switch kept quiet", APP, () => red(() => story({ file: "/desktop/main.mjs", from: 'if (use === "own-refused") t.rows.push(', to: 'if (false) t.rows.push(' }), /the switch went unsaid/));
test("IN THE APP · RED: an answer that carries the token's ending", APP, () => red(() => story({ file: "/desktop/main.mjs", from: "const view = () => ({ saved: OWN_KEYS.status(SHARED_GITHUB).saved,", to: "const view = () => ({ ends: OWN_KEYS.status(SHARED_GITHUB).ends, saved: OWN_KEYS.status(SHARED_GITHUB).saved," }), /a token \(or its ending\) was shown/));

test("the screens: one box in App settings, reached from All products; the product's own box is optional; the module is in the installer", () => {
  const UI = read("desktop/ui.html"); for (const w of ['id="navapp" type="button">App settings<', 'id="ghtk" type="password"', "Save and test all products", "A GitHub token for this product only (optional)", "Use the shared token instead", "tokenNote", "SCREENS, { appSettings"]) assert.ok(UI.includes(w), w);
  assert.ok(read("desktop/build.mjs").includes('"github-token.mjs"'));
});
