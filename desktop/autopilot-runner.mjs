#!/usr/bin/env node
/**
 * 🔴 RR-386 §2.4 · THE RUNNER: the autopilot cycle while the client's computer is OFF. Run on a schedule (.github/workflows/autopilot.yml,
 * once a day) — or by hand. For every product our server says is due (site/autopilot-server.mjs, which leases it for 6 hours):
 *   1. takes the product's data and the keys the client typed for it (sealed on the server; held in this process's memory only);
 *   2. starts the app itself, headless, on a fresh folder (desktop/main.mjs --data=<tmp> --port=0): the SAME code and the SAME cycle as
 *      the client's own app, with the same caps and the same Monthly AI limit (the ledgers travel with the data: one budget, one count);
 *   3. runs one cycle (POST …/autopilot/run, wait) and stops the app by its PID;
 *   4. sends the data back as the next version and the cycle's report (the server e-mails the weekly report).
 * It prints nothing about a product but a short code (the logs of a public repository's job are public): no name, no page, no key.
 *   AUTOPILOT_SERVER=https://… AUTOPILOT_RUNNER_KEY=… node desktop/autopilot-runner.mjs [--max-hours=5]
 */
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { apClient, unpackFiles, packFiles } from "./autopilot-sync.mjs";
import { TARGETS, testGithubConnection, previewOf, withKnownFolder } from "./publish.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const code = (key) => String(key).slice(0, 6);
export const keyEnvFor = (product, keys, conn) => {
  const ID = String(product).toUpperCase().replace(/[^A-Z0-9]/g, "_"), env = {};
  if (keys.ANTHROPIC_API_KEY) env.ANTHROPIC_API_KEY = keys.ANTHROPIC_API_KEY;
  if (keys.DATAFORSEO_LOGIN && keys.DATAFORSEO_PASSWORD) { env.DATAFORSEO_LOGIN = keys.DATAFORSEO_LOGIN; env.DATAFORSEO_PASSWORD = keys.DATAFORSEO_PASSWORD; }
  if (keys.PAGESPEED_API_KEY) env.PAGESPEED_API_KEY = keys.PAGESPEED_API_KEY;
  if (keys.VERCEL_BYPASS) env[`VERCEL_BYPASS_${ID}`.slice(0, 64)] = keys.VERCEL_BYPASS;
  const k = TARGETS.find((t) => t.id === conn?.kind)?.keyName; if (k && keys.GITHUB_TOKEN) env[`${k}_${ID}`.slice(0, 64)] = keys.GITHUB_TOKEN;
  return env;
};
/** one product's cycle, the app started headless on its own folder → { ok, cycle, weekly, files }
 * 🔴 RR-387 B4: whatever happens (the app does not start, the cycle runs out of time, an error), the folder is packed AFTER the app is stopped
 * and handed back — its money ledger holds every AI call made so far, so the client's one budget never loses a spend */
export async function runOne({ item, keys, files, node = process.execPath, main = join(HERE, "main.mjs"), maxMs = 5 * 3600e3, pollMs = 10000, extraConfig = {}, baseEnv = process.env }) {
  const dir = mkdtempSync(join(tmpdir(), "av-runner-")), product = item.product;
  let child = null, result = { ok: false, why: "the run did not start" };
  const stop = async () => { if (child && child.exitCode === null) { child.kill(); await new Promise((res) => { const t = setTimeout(res, 15000); child.once("exit", () => { clearTimeout(t); res(); }); }); } };
  try {
    unpackFiles(dir, product, files);
    const cfgFile = join(dir, "config.json"); let cfg = {}; try { cfg = JSON.parse(readFileSync(cfgFile, "utf8")); } catch { cfg = {}; }
    /* the runner's app: its own timers off (it does ONE cycle when asked), no browser, nothing opened */
    writeFileSync(cfgFile, JSON.stringify({ ...cfg, weeklyFirstMs: 2147483647, autopilotFirstMs: 2147483647, almiSeoFirstMs: 2147483647, collectWaiting: false, autopilotLocal: true, secretsFromEnvOnly: true, ...extraConfig }, null, 2));
    let conn = null; try { conn = JSON.parse(readFileSync(join(dir, "products", product, "publish.json"), "utf8")); } catch { conn = null; }
    const env = Object.fromEntries(Object.entries(baseEnv).filter(([k]) => !/^(AUTOPILOT_RUNNER_KEY|AUTOPILOT_SERVER)$/.test(k) && !/_API_KEY$|_TOKEN$|PASSWORD|_LOGIN$|_BYPASS/.test(k)));
    child = spawn(node, [main, `--data=${dir}`, "--port=0"], { stdio: "ignore", env: { ...env, ...keyEnvFor(product, keys, conn) } });
    for (let i = 0; i < 300 && !existsSync(join(dir, "run.json")); i++) await new Promise((r) => setTimeout(r, 100));
    if (!existsSync(join(dir, "run.json"))) { result = { ok: false, why: "the app did not start" }; return result; }
    const url = `http://127.0.0.1:${JSON.parse(readFileSync(join(dir, "run.json"), "utf8")).port}`;
    /* started, then watched: one request may not wait a whole cycle (an HTTP client gives up on headers after 300 s — the first real proof) */
    const base = `${url}/api/products/${encodeURIComponent(product)}/autopilot`, t0 = Date.now();
    const s = await fetch(`${base}/run`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ where: "runner", ...(extraConfig.dryCycle === true ? { start: true } : {}) }) /* a dry cycle runs in Review first too: it sends nothing */, signal: AbortSignal.timeout(60000) }).then((x) => x.json()).catch((e) => ({ ok: false, line: String(e?.message ?? e) }));
    if (!s.started) { result = { ok: false, why: s.line ?? s.refused ?? "the cycle did not start" }; return result; }
    let cycle = null;
    while (Date.now() - t0 < maxMs) { await new Promise((r) => setTimeout(r, pollMs)); const a = await fetch(base, { signal: AbortSignal.timeout(60000) }).then((x) => x.json()).catch(() => null); if (a && !a.busy) { const c = a.cycle; if (c?.done && Date.parse(c.on) >= t0 - 5000) { cycle = c; break; } } }
    if (!cycle) cycle = { on: new Date(t0).toISOString(), ok: false, usd: 0, stopped: true, steps: [{ name: "Time", ok: false, line: `The cycle did not finish in ${Math.round((maxMs / 3600e3) * 10) / 10} hours: it was stopped; what it spent is kept, and it goes on at the next run.` }] };
    let weekly = null; try { weekly = JSON.parse(readFileSync(join(dir, "products", product, "autopilot-weekly.json"), "utf8")); } catch { weekly = null; }
    result = { ok: Boolean(cycle.done), cycle, weekly }; return result;
  } catch (e) { result = { ok: false, why: String(e?.message ?? e).slice(0, 120) }; return result; }
  finally {
    await stop(); /* the app first, so its ledger is on disk as it stopped */
    try { result.files = packFiles(dir, product); } catch { /* nothing to hand back */ }
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
}

/** 🔴 RR-417 · the server's answer as JSON, or a named error: its status and what it is — never "Unexpected token 'T'" (a plain-text page
 * read as JSON hid the server's real state for five days) */
export async function answerOf(r, what) {
  const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { j = null; }
  if (r.status === 409 && j?.locked) throw Object.assign(new Error(`the server cannot read its saved ${what} (sealed with an older server key)`), { locked: true });
  if (!r.ok || !j) throw new Error(`the server answered ${r.status}${j ? "" : " (not JSON)"} for the ${what}`);
  return j;
}
/** every due product, one after the other */
export async function runDue({ server, runnerKey, log = console.log, ...o }) {
  const headers = { "x-autopilot-runner": runnerKey }, base = server, c = apClient({ base, headers, prefix: "/runner/autopilot" });
  /* 🔴 RR-387 B5: a refused key is said, never hidden as "nothing is due" */
  const res = await fetch(new URL("/runner/autopilot/due", base), { headers, signal: AbortSignal.timeout(60000) }).catch((e) => ({ status: 0, why: String(e?.message ?? e) }));
  if (res.status === 401) { log("The server REFUSED the runner's key (401): AUTOPILOT_RUNNER_KEY in GitHub is not the value in Vercel."); return [{ ok: false, refused: true }]; }
  if (res.status !== 200) { log(`The server did not answer the runner (${res.status || res.why}).`); return [{ ok: false }]; }
  const due = await res.json().catch(() => ({ due: [] }));
  const out = [];
  /* 🔴 RR-417: a product the server can no longer read (sealed under an older server key) is not handed out; the server has told the client
   * (app, phone page). The runner SAYS it, as a warning on the job — it cannot fix it: only the client's app can send the product again */
  for (const l of due.locked ?? []) { log(`::warning::${code(l.key)}: LOCKED — the server cannot read its saved ${[l.bundle && "copy", l.keys && "keys"].filter(Boolean).join(" and ") || "data"} (sealed with an older server key). Not run; the client's app must send it again.`); out.push({ key: l.key, ok: true, locked: true }); }
  for (const item of due.due ?? []) {
    const statePath = `/runner/autopilot/${item.key}/state`;
    try {
      const keys = (await answerOf(await fetch(new URL(`/runner/autopilot/${item.key}/secrets`, base), { headers, signal: AbortSignal.timeout(60000) }), "keys")).keys ?? {};
      const got = await c.pull(item.key, { statePath }); if (!got) { log(`${code(item.key)}: nothing kept`); continue; }
      const r = await runOne({ item, keys, files: got.files, ...o });
      if (r.files) await c.push(item.key, got.version + 1, r.files, { from: "runner", on: new Date().toISOString(), stopped: !r.ok }, { statePath }); /* B4: a run that stopped too: its spend is in the ledger it hands back */
      await fetch(new URL(`/runner/autopilot/${item.key}/done`, base), { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ cycle: r.cycle ?? { on: new Date().toISOString(), ok: false, usd: 0, steps: [{ name: "Start", ok: false, line: r.why ?? "the cycle did not run" }] }, weekly: r.weekly }), signal: AbortSignal.timeout(60000) });
      const steps = r.cycle?.steps ?? []; log(`${code(item.key)}: cycle ${r.ok ? "ran" : "did not run"}; ${steps.filter((s) => s.ok).length} of ${steps.length} steps ok`);
      out.push({ key: item.key, ok: r.ok, steps: steps.length });
    } catch (e) {
      const why = String(e?.message ?? e).replace(/https?:\/\/\S+/g, "<address>").slice(0, 80); log(`${code(item.key)}: stopped (${why})`); out.push({ key: item.key, ok: false });
      /* the lease is given back, said: the app and the next run are never locked out for 6 hours by a run that stopped */
      await fetch(new URL(`/runner/autopilot/${item.key}/done`, base), { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ cycle: { on: new Date().toISOString(), ok: false, usd: 0, steps: [{ name: "Runner", ok: false, line: `The run stopped: ${why}. It goes on at the next run.` }] } }), signal: AbortSignal.timeout(60000) }).catch(() => null);
    }
  }
  if (!out.length) log("No product is due.");
  else if (out.every((x) => x.locked)) log("No product could run: every due product is locked (above).");
  return out;
}

/** 🔴 26 Dec 2026 · ARE THE SAVED KEYS GOOD? One read-only question to each service with each product's own saved key: OK or refused, a token's
 * scopes and expiry — never a key, a name or a repository (this log is public). GitHub's two write rights are asked with requests that can
 * never succeed (a commit and a branch that do not exist): 422 = allowed, 403 = not */
export async function keysOf({ keys, conn, fetchImpl = fetch, ai = "https://api.anthropic.com", gh = "https://api.github.com" }) {
  const out = { ai: "not saved", github: "not saved" };
  if (keys.ANTHROPIC_API_KEY) { const r = await fetchImpl(`${ai}/v1/models?limit=1`, { headers: { "x-api-key": keys.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, signal: AbortSignal.timeout(20000) }).catch(() => null); out.ai = r?.ok ? "OK" : r ? `REFUSED (${r.status})` : "no answer"; }
  if (keys.GITHUB_TOKEN && conn?.kind !== "github") out.github = "saved, but this product does not publish through GitHub";
  else if (keys.GITHUB_TOKEN) {
    const h = { authorization: `Bearer ${keys.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "AlmiVisibility" };
    const t = await testGithubConnection({ target: conn, key: keys.GITHUB_TOKEN, fetchImpl, testBase: gh, allowLocal: gh !== "https://api.github.com" }), no = t.rows.find((x) => !x.ok);
    const seen = await fetchImpl(`${gh}/repos/${conn.repo}`, { headers: h, signal: AbortSignal.timeout(20000) }).catch(() => null), classic = seen?.headers.get("x-oauth-scopes"), ends = seen?.headers.get("github-authentication-token-expiration");
    let pulls = null; if (t.ok && previewOf(conn)) { const p = await fetchImpl(`${gh}/repos/${conn.repo}/pulls`, { method: "POST", headers: { ...h, "content-type": "application/json" }, body: JSON.stringify({ title: "access check", head: "almivisibility-no-such-branch", base: "almivisibility-no-such-base" }), signal: AbortSignal.timeout(20000) }).catch(() => null); pulls = p?.status === 422 ? "yes" : `NO (${p?.status ?? "no answer"})`; }
    out.github = `${t.ok && !String(pulls ?? "").startsWith("NO") ? "OK" : `REFUSED (${no ? `${no.check} ${no.status}` : "pull requests"})`}; contents write: ${t.ok ? "yes" : "no"}${pulls ? `; pull requests write: ${pulls}` : ""}; ${classic ? `scopes: ${classic}` : "fine-grained token"}; ${ends ? `expires ${String(ends).slice(0, 10)}` : "no expiry named"}`;
  }
  out.ok = out.ai === "OK" && (out.github.startsWith("OK") || conn?.kind !== "github"); return out;
}
/** --keys: every product's saved keys; --dry=<first letters of a product's code>: one whole cycle with nothing sent and nothing kept, $0 of AI */
export async function lookOnly({ server, runnerKey, dry = null, log = console.log, ...o }) {
  const headers = { "x-autopilot-runner": runnerKey }, r = await fetch(new URL("/runner/autopilot/list", server), { headers, signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (r?.status !== 200) { log(`The server did not list its products (${r?.status ?? "no answer"}).`); return [{ ok: false }]; }
  const all = (await r.json()).list ?? [], items = dry ? all.filter((x) => x.key.startsWith(dry) || x.product === dry) : all, c = apClient({ base: server, headers, prefix: "/runner/autopilot" }), out = [];
  if (!items.length) { log("No such product on the server."); return [{ ok: false }]; }
  for (const item of items) {
    try {
      const keys = (await answerOf(await fetch(new URL(`/runner/autopilot/${item.key}/secrets`, server), { headers, signal: AbortSignal.timeout(60000) }), "keys")).keys ?? {};
      const got = await c.pull(item.key, { statePath: `/runner/autopilot/${item.key}/state` }); let conn = null; try { conn = withKnownFolder(JSON.parse(got.files[`products/${item.product}/publish.json`])); } catch { conn = null; }
      if (!dry) { const k = await keysOf({ keys, conn, ...(o.bases ?? {}) }); log(`${code(item.key)} (${item.mode}): AI key ${k.ai} | GitHub token ${k.github}`); out.push({ key: item.key, ...k }); continue; }
      const x = await runOne({ item, keys: keys.ANTHROPIC_API_KEY ? { ANTHROPIC_API_KEY: keys.ANTHROPIC_API_KEY } : {}, files: got.files, ...o, extraConfig: { ...(o.extraConfig ?? {}), dryCycle: true, aiMonthlyCapUSD: 0 } });
      const steps = x.cycle?.steps ?? []; for (const s of steps) log(`  ${s.name}: ${s.notRun ? "NOT RUN" : s.ok ? "ok" : "needs a look"}`);
      const end = Boolean(x.ok && !x.cycle?.aiStopped && steps.at(-1)?.key === "report"); log(`${code(item.key)} (${item.mode}): dry cycle ${end ? "REACHED THE END" : `did NOT reach the end (${x.cycle?.aiStopped ? "the AI key was refused" : x.why ?? "a step stopped it"})`}; nothing sent, nothing kept`); out.push({ key: item.key, ok: end, cycle: x.cycle });
    } catch (e) { log(`${code(item.key)}: ${String(e?.message ?? e).replace(/https?:\/\/\S+/g, "<address>").slice(0, 90)}`); out.push({ key: item.key, ok: false }); }
  }
  return out;
}

/** 28 Dec 2026 · --copy=<from>:<to>[,<to>] --names=ai|github|both: the server copies its own saved key between two products (site/autopilot-server.mjs
 * copyKeys). Only product codes go out and only words come back: no key passes through this process or its public log */
export async function copyBetween({ server, runnerKey, from, to, names, log = console.log, fetchImpl = fetch }) {
  const headers = { "x-autopilot-runner": runnerKey }, r = await fetchImpl(new URL("/runner/autopilot/list", server), { headers, signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (r?.status !== 200) { log(`The server did not list its products (${r?.status ?? "no answer"}).`); return [{ ok: false }]; }
  const all = (await r.json()).list ?? [], one = (c) => { const m = /^[0-9a-f]{6,32}$/.test(c) ? all.filter((x) => x.key.startsWith(c)) : []; return m.length === 1 ? m[0] : null; }, src = one(from), out = [];
  for (const c of to) { const dst = one(c); if (!src || !dst) { log("No such product code (or more than one)."); out.push({ ok: false }); continue; }
    const x = await fetchImpl(new URL(`/runner/autopilot/${dst.key}/copy`, server), { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ from: src.key, names }), signal: AbortSignal.timeout(120000) }).then((q) => q.json()).catch(() => null);
    log(`${code(src.key)} to ${code(dst.key)}: ${x?.said ? Object.entries(x.said).map(([k, v]) => `${k === "GITHUB_TOKEN" ? "GitHub token" : "AI key"} ${v}`).join(" | ") : x?.why ?? "no answer (does the server have this action yet?)"}`); out.push({ ok: x?.ok === true, said: x?.said }); }
  return out;
}

/** 🔴 RR-387 B5 · does the server accept this runner's key? Without printing it, and with NO cycle: the side-effect-free ping (an older server
 * without it: the due list's answer only — nothing is run, and nothing is due while no product has autopilot on) */
export async function checkKey({ server, runnerKey, log = console.log, fetchImpl = fetch }) {
  const headers = { "x-autopilot-runner": runnerKey };
  let r = await fetchImpl(new URL("/runner/autopilot/ping", server), { headers, signal: AbortSignal.timeout(60000) }).catch(() => null);
  let how = "ping";
  if (r?.status === 404) { r = await fetchImpl(new URL("/runner/autopilot/due", server), { headers, signal: AbortSignal.timeout(60000) }).catch(() => null); how = "due list (older server; nothing is run)"; }
  const ok = r?.status === 200, line = ok ? `The server ACCEPTS the runner's key (${how}): GitHub and Vercel hold the same value.` : r?.status === 401 ? `The server REFUSES the runner's key (${how}): GitHub and Vercel hold DIFFERENT values.` : `The server did not answer (${r?.status ?? "no answer"}).`;
  log(line); return { ok, status: r?.status ?? 0, how };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = process.env.AUTOPILOT_SERVER, runnerKey = process.env.AUTOPILOT_RUNNER_KEY, hours = Number((process.argv.find((a) => a.startsWith("--max-hours=")) ?? "").split("=")[1]) || 5;
  if (!server || !runnerKey) { console.log("Not set up: AUTOPILOT_SERVER and AUTOPILOT_RUNNER_KEY are needed (nothing ran)."); process.exit(process.argv.includes("--check") ? 1 : 0); }
  if (process.argv.includes("--check")) { const c = await checkKey({ server, runnerKey }); process.exit(c.ok ? 0 : 1); }
  const copy = (process.argv.find((a) => a.startsWith("--copy=")) ?? "").slice(7); if (copy) { const [from, to = ""] = copy.split(":"), n = (process.argv.find((a) => a.startsWith("--names=")) ?? "").slice(8), names = { ai: ["ANTHROPIC_API_KEY"], github: ["GITHUB_TOKEN"], both: ["ANTHROPIC_API_KEY", "GITHUB_TOKEN"] }[n]; if (!names) { console.log("Name the keys: ai, github or both."); process.exit(1); } const l = await copyBetween({ server, runnerKey, from, to: to.split(",").filter(Boolean), names }); process.exit(l.length && l.every((x) => x.ok) ? 0 : 1); }
  const dry = (process.argv.find((a) => a.startsWith("--dry=")) ?? "").slice(6); if (dry || process.argv.includes("--keys")) { const l = await lookOnly({ server, runnerKey, dry: dry || null, maxMs: 60 * 60000 }); process.exit(l.every((x) => x.ok) ? 0 : 1); }
  const r = await runDue({ server, runnerKey, maxMs: hours * 3600e3 }); process.exit(r.some((x) => !x.ok) ? 1 : 0);
}
