/**
 * RR-474b (owner, 19 Dec 13:14): 1(c) ONE Autopilot cycle at a time in the whole app ("today 4 ran together"); 2 running jobs in ONE small
 * corner panel with a counter and a minimise button; 4 a refused Anthropic key is said in red and stops the AI steps ("0 pages are ready,
 * with no error"). Every gate is seen RED on an injected fault, for its own reason, then GREEN. No real key, no call leaves this computer.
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

const REPO = join(dirname(fileURLToPath(import.meta.url)), ".."), read = (f) => readFileSync(join(REPO, f), "utf8"), UI = read("desktop/ui.html");
const LINE = "Your Anthropic key was refused — paste a new key in Settings → Your AI assistant.";
const once = (t, a, b) => { assert.equal(t.split(a).length, 2, `fault anchor not found once: ${a}`); return t.replace(a, () => b); };
/** a module with one line changed, from memory (its relative imports point back at the repository) */
const faulted = (file, a, b) => import(`data:text/javascript;base64,${Buffer.from(once(read(file), a, b).replace(/from "\.\//g, `from "${pathToFileURL(join(REPO, "desktop")).href}/`)).toString("base64")}`);
const red = async (fn, reason) => { await assert.rejects(async () => fn(), (e) => { assert.match(String(e.message), reason); return true; }); };

/* ── 1(c) ── */
const oneOnly = (A) => {
  const g = A.oneCycle({ nameOf: (id) => id.toUpperCase() }); assert.deepEqual(g.ask("a"), { ok: true }); assert.equal(g.take("a"), true);
  assert.equal(g.take("b"), false, "a second product started beside the first"); assert.equal(g.take("a"), false, "the same product started twice");
  assert.equal(g.ask("a").joined, true); assert.match(g.ask("a").line, /already running/); assert.match(g.ask("b").line, /working on A now\. Only one cycle runs at a time/);
  g.release("b"); assert.equal(g.running("a"), true, "another product's end freed the lock"); g.release("a"); assert.equal(g.take("b"), true);
};
test("1(c) · the lock: a second start joins the running cycle or is refused with a plain line; RED on two faults", async () => {
  oneOnly(await import("../desktop/autopilot.mjs"));
  await red(async () => oneOnly(await faulted("desktop/autopilot.mjs", "if (now) return false; let done;", "if (now?.id === id) return false; let done;")), /a second product started beside the first/);
  await red(async () => oneOnly(await faulted("desktop/autopilot.mjs", "if (now?.id !== id) return; const d", "if (!now) return; const d")), /another product's end freed the lock/);
});
test("1(c) · the timer takes the product that waited longest, one that broke off goes to the back", async () => {
  const { nextDue, apState } = await import("../desktop/autopilot.mjs"), now = Date.parse("2026-12-19T08:00:00Z"), st = (h) => apState({ mode: "autopilot", last: h === null ? null : { on: new Date(now - h * 36e5).toISOString() } });
  const rows = [{ id: "a", st: st(30) }, { id: "b", st: st(50) }, { id: "c", st: st(2) }, { id: "d", st: st(null) }];
  assert.equal(nextDue(rows, now).id, "d"); rows[3].tried = now - 1000; assert.equal(nextDue(rows, now).id, "b"); assert.equal(nextDue([rows[2]], now), null); assert.equal(nextDue([{ ...rows[2], again: true }], now).id, "c");
});

/* ── 4 ── */
const steps = (A, order, extra = {}) => Object.fromEntries(A.STEPS.map((s) => [s.key, async () => { order.push(s.key); extra[s.key]?.(); return { ok: true, line: `${s.key}: 0 found` }; }]));
const stopsAi = async (A) => {
  let order = []; const c = await A.runCycle({ mode: A.MODES.AUTO, steps: steps(A, order), estimate: async () => [], budget: { left: 5 }, aiStop: () => LINE });
  assert.deepEqual(order, ["liveScan", "report"], "a step that needs the AI ran with a refused key"); assert.equal(c.ok, false); assert.equal(c.aiStopped, LINE); assert.equal(c.steps.find((s) => s.key === "answers").line, LINE); assert.match(c.steps.find((s) => s.key === "gate").line, /nothing was changed on your site/);
  order = []; let bad = null; const m = await A.runCycle({ mode: A.MODES.AUTO, steps: steps(A, order, { answers: () => { bad = LINE; } }), estimate: async () => [], budget: { left: 5 }, aiStop: () => bad });
  assert.equal(m.steps.find((s) => s.key === "answers").line, LINE, "0 results reported as if everything were fine"); assert.equal(m.ok, false); assert.ok(!order.includes("gate"), "published after the AI was refused half way");
  order = []; const g = await A.runCycle({ mode: A.MODES.AUTO, steps: steps(A, order), estimate: async () => [], budget: { left: 5 } }); assert.equal(g.ok, true); assert.equal(order.length, A.STEPS.length);
};
test("4 · the cycle: refused before or during a step, the AI steps stop with the red line and nothing is published; RED on two faults", async () => {
  await stopsAi(await import("../desktop/autopilot.mjs"));
  await red(async () => stopsAi(await faulted("desktop/autopilot.mjs", "cycle.aiStopped ??= aiStop() ?? undefined;", ";")), /ran with a refused key/);
  await red(async () => stopsAi(await faulted("desktop/autopilot.mjs", "if (stop) { cycle.aiStopped = stop;", "if (false) { cycle.aiStopped = stop;")), /0 results reported as if everything were fine/);
});
test("4 · the watch: a 401 is known at once and kept, later calls never leave, one is let through later, a good answer clears it; other errors and other sites are not about the key", async () => {
  const { aiKeyWatch, refusedLine } = await import("../desktop/ai-key.mjs"); let t = 1e6, status = 401, body = "{}", kept = null; const went = [];
  const W = aiKeyWatch({ fetchImpl: async (u) => { went.push(String(u)); return new Response(body, { status }); }, bases: ["https://ai.test"], now: () => t, load: () => kept, save: (x) => { kept = x; } }), AI = "https://ai.test/v1/messages";
  assert.equal((await W.fetch("https://other.test/v1/messages")).status, 401); assert.equal(W.state(), null, "another site's 401 was taken for the key");
  status = 429; await W.fetch(AI); status = 400; body = "bad schema"; await W.fetch(AI); assert.equal(W.state(), null);
  status = 401; const t0 = t; assert.equal((await W.fetch(AI)).status, 401); assert.equal(W.state().line, LINE); assert.equal(W.hitSince(t0), true); assert.ok(kept?.on); assert.ok(!JSON.stringify(kept).includes("key:"));
  const n = went.length; t += 1000; assert.equal((await W.fetch(AI)).status, 401); assert.equal(went.length, n, "a refused key was sent again"); assert.equal(W.hitSince(t), true);
  t += 11 * 60e3; status = 200; assert.equal((await W.fetch(AI)).status, 200); assert.equal(W.state(), null); assert.equal(kept, null);
  status = 400; body = '{"error":{"message":"Your credit balance is too low to access the Anthropic API"}}'; await W.fetch(AI); assert.match(W.line(), /no credit left/); assert.match(refusedLine("key", "runner"), /kept on our server was refused — paste a new key in Pages → Autopilot → While this computer is off\./);
});
test("4 · the board: a job that met the refusal never ends as '0 pages are ready'; RED on one fault", async () => {
  const run = (J) => { let t = 1000, hit = false; const B = J.jobBoard({ now: () => t, overrule: () => (hit ? LINE : null) }); B.start("m", { kind: "make", label: "Making your pages" }); hit = true; t = 31000; B.finish("m", { ok: true, line: "0 pages are ready." }); t = 41000; const j = B.list()[0]; assert.equal(j.line, LINE, "the job said it went well"); assert.equal(j.ok, false); assert.equal(j.ago, 10); };
  run(await import("../desktop/jobs.mjs")); await red(async () => run(await faulted("desktop/jobs.mjs", "if (stop) { ok = false; line = stop; }", "")), /the job said it went well/);
});

/* ── 2 ── */
const J = (key, o = {}) => ({ key, product: "p", kind: "autopilot", label: `Job ${key}`, done: 0, of: 0, what: "Working", running: true, ok: null, line: null, seconds: 60, ago: null, ...o });
const panelOf = (ui) => { const cut = ui.slice(ui.indexOf("const jobHtml = (j)"), ui.indexOf("function drawJobs(")).replace(/\/\* 🔴 RR-372[\s\S]*?const jobStops/, "const jobStops").replace(/let DOWN = 0[^\n]*\n/, ""); return new Function("esc", `${cut}; return jobsPanel;`)((s) => String(s ?? "").replace(/</g, "&lt;")); };
const smallPanel = (ui) => {
  const P = panelOf(ui), four = ["a", "b", "c", "d"].map((k) => J(k)), h = P(four), cards = (x) => x.split('class="jobcard"').length - 1;
  assert.equal(cards(h), 1, "more than one full card on screen"); assert.match(h, /4 jobs running/); assert.match(h, /data-jobmin[^>]*>Minimise</); assert.equal(h.split("data-jobopen").length - 1, 3); assert.match(P(four, { open: "c" }), /class="jobcard" data-job="c"/);
  const min = P(four, { min: true }); assert.equal(cards(min), 0); assert.match(min, /4 jobs running/); assert.match(min, />Show</);
  assert.match(P([J("x", { running: false, ok: true, ago: 2, line: "Done." })]), /✓/); assert.equal(P([J("x", { running: false, ok: true, ago: 9 })]), "", "a finished job stayed"); assert.equal(P([J("x", { running: false, ok: false, ago: 31 })]), "", "a finished job stayed"); assert.equal(P([]), "");
  const css = /#jobbar\{([^}]*)\}/.exec(ui)[1]; assert.match(css, /position:fixed;right:12px;bottom:12px/, "the panel is not in the corner"); assert.match(css, /width:min\(320px/); assert.match(css, /max-height:min\(40vh,280px\)/); assert.match(ui, /document\.body\.style\.paddingBottom = html/, "the end of the page can be hidden");
};
test("2 · one small corner panel: a counter, one full card, minimise, ended jobs go by themselves; RED on four faults", async () => {
  smallPanel(UI);
  await red(() => smallPanel(once(UI, '${top ? jobHtml(top) : ""}', '${run.map(jobHtml).join("")}')), /more than one full card/);
  await red(() => smallPanel(once(UI, "(j.ago ?? 0) < 8)", "true)")), /a finished job stayed/);
  await red(() => smallPanel(once(UI, "#jobbar{position:fixed;right:12px;bottom:12px;", "#jobbar{position:sticky;top:0;")), /not in the corner/);
  await red(() => smallPanel(once(UI, "document.body.style.paddingBottom = html", "void html")), /end of the page can be hidden/);
});
test("1(b) · the Autopilot screen names the chosen mode and switches it with one click; where the pages go is said", () => {
  for (const w of ['data-apmode>${on ? "Go live" : "Review first"}', 'data-mode="autopilot" aria-pressed="${on}">Go live', 'data-mode="review" aria-pressed="${!on}">Review first', "mode: b.dataset.mode", "data-aptarget", "there is no preview in between", "data-apaibad"]) assert.ok(UI.includes(w), w);
});

/* ── the real app ── */
/* four products need four site addresses (one product per website), and macOS answers on 127.0.0.1 only: there these five are skipped, said so, and Windows and Linux hold them */
const APP = { timeout: 180000, skip: process.platform === "darwin" ? "macOS has no 127.0.0.2 to 127.0.0.4" : false };
const listen = (h, ip = "127.0.0.1") => new Promise((ok, no) => { const s = createServer(h); s.once("error", no); s.listen(0, ip, () => ok({ s, url: `http://${ip}:${s.address().port}` })); });
/** the app with four products whose Autopilot is on, and a stand-in for Anthropic that refuses every key but one */
/* Node 24.15.0 aborts inside its own network code now and then on the owner's machine (0xC0000409, RR-372; the shipped app carries another, pinned Node): that exit alone, and only once, starts over */
const inApp = (fn, o) => inAppOnce(fn, o).catch((e) => { if (/the app ended \(3221226505\)/.test(e.message)) return inAppOnce(fn, o); throw e; });
async function inAppOnce(fn, { fault = null, tick = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "rr474b-app-")), kp = generateKeyPairSync("ed25519"); writeFileSync(join(dir, "licence-public.pem"), kp.publicKey.export({ type: "spki", format: "pem" }));
  const asked = { models: 0, messages: 0 }, A = await listen((q, r) => { const models = q.url.includes("/models"); asked[models ? "models" : "messages"]++; q.resume(); r.setHeader("content-type", "application/json"); const good = q.headers["x-api-key"] === "sk-fake-good-rr474b"; r.statusCode = good ? 200 : 401; setTimeout(() => r.end(JSON.stringify(good ? { data: [], content: [{ type: "text", text: "{}" }], usage: {} } : { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } })), models ? 1500 : 0); /* the key is asked about first, slowly: the first cycle is still at work when the second start comes */ });
  /* the site answers slowly, so a cycle is still at work when the next start comes */
  const Cs = await Promise.all([1, 2, 3, 4].map((n) => listen((q, r) => { setTimeout(() => { r.setHeader("content-type", "text/html"); r.end("<!doctype html><title>ExamApp</title><h1>ExamApp</h1>"); }, 400); }, `127.0.0.${n}`)));
  const { makeOwnerLicence } = await import("../services/licence/service.mjs");
  writeFileSync(join(dir, "config.json"), JSON.stringify({ testSecretsInMemory: true, testAiKeyCheck: true, testAllowLocalSites: true, testOffline: true, keysDir: dir, owner: makeOwnerLicence({ privateKeyPem: kp.privateKey.export({ type: "pkcs8", format: "pem" }), now: Date.now() }), licenceUrl: "http://127.0.0.1:9/", updateChannelUrl: "http://127.0.0.1:9/", autopilotServerUrl: "http://127.0.0.1:9/", aiApiBase: A.url, toasts: false, ...(tick ? { testAutopilotTick: true, autopilotFirstMs: 12000, testAutopilotNextMs: 50 } : {}) }));
  const p = spawn(process.execPath, ["--import", pathToFileURL(join(REPO, "test", "helpers", "rr474b-fault.mjs")).href, join(REPO, "desktop", "main.mjs"), `--data=${dir}`], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true, env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/_API_KEY$|_TOKEN$|PASSWORD/.test(k))), ANTHROPIC_API_KEY: "sk-fake-old-refused", RR474B_FAULT: fault ? JSON.stringify(fault) : "" } });
  let said = ""; p.stderr.on("data", (d) => { said = (said + d).slice(-3000); });
  try {
    for (let i = 0; i < 200 && !existsSync(join(dir, "run.json")); i++) await new Promise((r) => setTimeout(r, 100)); assert.ok(existsSync(join(dir, "run.json")), "the app did not start");
    const url = `http://127.0.0.1:${JSON.parse(readFileSync(join(dir, "run.json"), "utf8")).port}`, post = (x, o) => fetch(url + x, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) }).then((r) => r.json()), /* a busy app may drop an idle connection (ECONNRESET): asked once more; an app that died fails the second time too */ get = (x) => fetch(url + x).catch(() => fetch(url + x)).then((r) => r.json()), ids = [];
    for (const [i, n] of ["Alpha", "Beta", "Gamma", "Delta"].entries()) { const id = (await post("/api/products", { name: n, site: Cs[i].url, goal: { grow: "website", hasWebsite: true } })).product?.id; assert.ok(id, n); ids.push(id); await post(`/api/products/${id}/setup`, { id: "aiConnection", value: { provider: "anthropic" } }); await post(`/api/products/${id}/autopilot`, { mode: "autopilot" }); }
    return await fn({ dir, post, get, ids, asked, until: async (f, ms = 60000) => { const t0 = Date.now(); for (;;) { const x = await f(); if (x) return x; if (Date.now() - t0 > ms) return null; await new Promise((r) => setTimeout(r, 60)); } } });
  } catch (e) { /* the app's own last words, when it died */ await new Promise((r) => setTimeout(r, 500)); if (p.exitCode !== null || p.signalCode) throw new Error(`${e.message} | the app ended (${p.exitCode ?? p.signalCode}): ${said}`); if (e.cause) e.message += ` | ${e.cause.code ?? e.cause.message}`; throw e; }
  finally { p.kill(); for (const x of [A, ...Cs]) { x.s.closeAllConnections?.(); x.s.close(); } await new Promise((r) => setTimeout(r, 200)); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
}
const runs = (dir, id) => { try { return JSON.parse(readFileSync(join(dir, "products", id, "autopilot-runs.json"), "utf8")); } catch { return []; } };
const buttons = (x) => inApp(async ({ dir, post, get, ids, asked, until }) => {
  const [a, b] = ids, R = (id, o = {}) => post(`/api/products/${id}/autopilot/run`, o), first = await R(a); assert.equal(first.started, true, JSON.stringify(first));
  const same = await R(a), other = await R(b); assert.equal(same.joined, true, "the same product started twice"); assert.match(other.refused ?? "", /working on Alpha now\. Only one cycle runs at a time/, "two cycles ran together");
  assert.equal((await get("/api/jobs")).jobs.filter((j) => j.running && j.kind === "autopilot").length, 1); assert.match((await get(`/api/products/${b}/autopilot`)).busyOther, /Alpha/);
  const c = await until(() => runs(dir, a).at(-1)); assert.ok(c, "the cycle did not end"); assert.equal(c.ok, false, "a refused key and the cycle said it went well"); assert.equal(c.aiStopped, LINE, "the refused key went unsaid"); assert.equal(asked.messages, 0, "an AI step ran with a refused key");
  const st = await until(async () => { const j = await get("/api/jobs"); return j.jobs.some((y) => y.running) ? null : j; }); assert.equal(st.ai.line, LINE); assert.equal(st.jobs.find((j) => j.kind === "autopilot").line, LINE); assert.equal((await get(`/api/products/${a}/autopilot`)).ai.line, LINE);
  /* a new key is tried before it is kept; a good one clears the red line */
  const K = (key) => post(`/api/products/${a}/setup`, { id: "aiConnection", value: { provider: "anthropic", key } }); assert.match((await K("sk-fake-bad-rr474b")).refused, /refused this key, so it was not saved/); assert.equal((await get("/api/jobs")).ai.line, LINE);
  assert.ok(!(await K("sk-fake-good-rr474b")).refused); assert.equal((await get("/api/jobs")).ai, null);
  const again = await R(a, { wait: true }); assert.equal(again.aiStopped ?? null, null); assert.ok(again.steps.find((s) => s.key === "answers").notRun !== true);
}, x);
test("IN THE APP · a second start joins or is refused; the refused key is said in red, stops the AI steps, and a good key clears it", APP, () => buttons());
test("IN THE APP · RED: the old lock (one per product) lets two run together", APP, () => red(() => buttons({ fault: { file: "/desktop/autopilot.mjs", from: "    ask: (id) => (!now ? { ok: true }", to: "    ask: (id) => (!now || now.id !== id ? { ok: true }" } }), /two cycles ran together/));
test("IN THE APP · RED: without the red line handed to the cycle, the refused key goes unsaid", APP, () => red(() => buttons({ fault: { file: "/desktop/main.mjs", from: "aiStop: () => (usesClaude(id) ? AI_KEY.line() : null),", to: "aiStop: () => null," } }), /the refused key went unsaid/));
const timer = (x) => inApp(async ({ dir, get, ids, until }) => {
  let most = 0; const all = await until(async () => { const n = (await get("/api/jobs")).jobs.filter((j) => j.running && j.kind === "autopilot").length; most = Math.max(most, n); return ids.every((id) => runs(dir, id).length) ? true : null; }, 90000);
  assert.ok(most <= 1, `${most} cycles ran together`); assert.ok(all, "a due product never had its turn"); for (const id of ids) assert.equal(runs(dir, id).length, 1);
}, { ...x, tick: true });
test("IN THE APP · the timer: four due products run one after the other, each once", APP, () => timer());
test("IN THE APP · RED: the old timer starts all four at once", APP, () => red(() => timer({ fault: { file: "/desktop/main.mjs", from: "  const next = nextDue(rows); if (!next || await serverCycle() || AP.busy()) return;", to: "  for (const x of rows) cycleNow(x.id, { approved: false, where: \"app\" }).catch(() => null); const next = null; if (!next) return;" } }), /[2-4] cycles ran together/));
