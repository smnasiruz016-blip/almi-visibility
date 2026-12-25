/**
 * RR-501 (owner, 26 Dec 2026): 1 the job bar never covers a button, at 430 px or 1280 px; 2 "System notifications" (all · only failures and
 * actions needed · off) is respected, and jobs that end close together come as ONE notification; 3 every job and notification names its
 * product, and the same job again is one entry with a run count. Gates are seen RED on an injected fault, for their own reason. No real
 * notification is shown, no key is used, no call leaves this computer.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { jobBoard } from "../desktop/jobs.mjs";
import * as NOTIFY from "../desktop/notify.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), ".."), read = (f) => readFileSync(join(REPO, f), "utf8"), UI = read("desktop/ui.html");
const once = (t, a, b) => { assert.equal(t.split(a).length, 2, `fault anchor not found once: ${a}`); return t.replace(a, () => b); };
const faulted = (file, a, b) => import(`data:text/javascript;base64,${Buffer.from(once(read(file), a, b).replace(/from "\.\//g, `from "${pathToFileURL(join(REPO, "desktop")).href}/`)).toString("base64")}`);
const red = (fn, reason) => assert.rejects(async () => fn(), (e) => { assert.match(String(e.message), reason); return true; });

/* ── 2 · the setting and the one combined notification ── */
const world = (N, mode) => { let t = 0, due = null; const sent = [], m = { mode }; const B = N.noticeBatch({ mode: () => m.mode, send: (x) => sent.push(x), now: () => t, later: (f, ms) => (due = { f, at: t + ms }), cancel: () => { due = null; } }); return { sent, set: (x) => { m.mode = x; }, add: (x) => B.add(x), go: (ms) => { const end = t + ms; while (due && due.at <= end) { t = due.at; const { f } = due; due = null; f(); } t = end; } }; };
const J = (o) => ({ name: "AlmiOET", label: "Making your pages", ok: true, line: "8 pages are ready for you.", tookSeconds: 300, ...o });
const setting = (N) => {
  const ends = [J({}), J({ name: "AlmiPTE", ok: false, line: "The site did not answer." }), J({ name: "AlmiCV", label: "Autopilot: one cycle", needs: true, line: "Waits for your OK." })];
  const titles = (mode) => { const w = world(N, mode); for (const j of ends) { const n = N.jobNotice(j); if (n) w.add(n); w.go(90000); } return w.sent.map((x) => x.title); };
  assert.deepEqual(titles("off"), [], "a notification came although they are off");
  assert.deepEqual(titles("important"), ["AlmiPTE — Making your pages", "AlmiCV — Autopilot: one cycle"], "only failures and actions needed");
  assert.deepEqual(titles("all"), ["AlmiOET — Making your pages", "AlmiPTE — Making your pages", "AlmiCV — Autopilot: one cycle"]);
  const w = world(N, "all"); w.add(N.jobNotice(J({}))); w.set("off"); w.go(90000); assert.deepEqual(w.sent, [], "switched off while one was waiting, and it still came");
};
test("2 · the setting is respected: all, only failures and actions needed, off; RED on two faults", async () => {
  setting(NOTIFY);
  await red(async () => setting(await faulted("desktop/notify.mjs", 'mode() === "all" || (mode() === "important" && x.kind !== "done")', "true")), /although they are off/);
  await red(async () => setting(await faulted("desktop/notify.mjs", "const list = held.filter(wanted);", "const list = held;")), /switched off while one was waiting/);
});
test("2 · the default is only failures and actions needed; the older switch in the config file still means off", () => {
  assert.equal(NOTIFY.noticeModeOf({}), "important"); assert.equal(NOTIFY.noticeModeOf(undefined), "important"); assert.equal(NOTIFY.noticeModeOf({ notices: "constructor" }), "important"); assert.equal(NOTIFY.noticeModeOf({ toasts: false }), "off"); assert.equal(NOTIFY.noticeModeOf({ toasts: false, notices: "all" }), "all");
  assert.equal(NOTIFY.jobNotice(J({ tookSeconds: 20 })), null, "a short job that went well says nothing"); assert.equal(NOTIFY.jobNotice(J({ ok: false, tookSeconds: 5 })).kind, "failed"); assert.equal(NOTIFY.jobNotice(J({ ok: false, stopped: true })), null, "the client stopped it: no news");
});
const together = (N) => {
  const w = world(N, "all"); for (const name of ["AlmiOET", "AlmiPTE", "AlmiCV"]) { w.add(N.jobNotice(J({ name }))); w.go(5000); } w.go(60000);
  assert.equal(w.sent.length, 1, "one notification per job"); assert.equal(w.sent[0].title, "3 jobs finished"); assert.equal(w.sent[0].line, "AlmiOET — Making your pages · AlmiPTE — Making your pages · AlmiCV — Making your pages");
  w.add(N.jobNotice(J({}))); w.add(N.jobNotice(J({ name: "B", ok: false }))); w.add(N.jobNotice(J({ name: "C", needs: true, line: "x" }))); w.go(60000); assert.equal(w.sent[1].title, "1 job finished, 1 job failed, 1 job needs you"); assert.match(w.sent[1].line, /^C — /, "what needs the client stands first");
  w.add(N.jobNotice(J({ line: "old" }))); w.add(N.jobNotice(J({ line: "new" }))); w.go(60000); assert.deepEqual(w.sent[2], { title: "AlmiOET — Making your pages", line: "new" });
  for (let i = 0; i < 12; i++) { w.add(N.jobNotice(J({ name: `P${i}` }))); w.go(10000); } assert.ok(w.sent.length > 3, "a steady stream of ends was never told"); w.go(90000); assert.ok(w.sent.length <= 6, "a steady stream was told one by one"); for (const x of w.sent) assert.ok(x.line.length <= 200, "the end of the line is cut off");
  const k = world(N, "important"); for (let i = 0; i < 5; i++) { k.add(N.jobNotice(J({ name: `P${i}`, ok: false, needs: true, line: "Your Anthropic key was refused" }))); k.go(300000); } assert.equal(k.sent.length, 1, "the same refused key was told again and again"); k.go(3600e3); k.add(N.jobNotice(J({ needs: true, line: "Your Anthropic key was refused" }))); k.go(60000); assert.equal(k.sent.length, 2);
};
test("2 · jobs that end close together are ONE notification; the same refused key is told once an hour; RED on two faults", async () => {
  together(NOTIFY);
  await red(async () => together(await faulted("desktop/notify.mjs", "timer = later(flush, Math.max(0, Math.min(waitMs, first + maxMs - t)));", "flush();")), /one notification per job/);
  await red(async () => together(await faulted("desktop/notify.mjs", "Math.min(waitMs, first + maxMs - t)", "waitMs")), /never told/);
});

/* ── 3 · names and run counts ── */
test("3 · the board names each job's product; the same job for the same product is one entry with its run count and latest status", () => {
  let t = 0; const ended = [], B = jobBoard({ now: () => t, nameOf: (id) => ({ a: "AlmiOET", b: "AlmiPTE" })[id] ?? (() => { throw new Error("gone"); })(), onFinish: (j) => ended.push(j) });
  const go = (id, end) => { B.start(`autopilot:${id}`, { product: id, kind: "autopilot", label: "Autopilot: one cycle" }); t += 1000; if (end) B.finish(`autopilot:${id}`, end); };
  go("a", { ok: false, line: "first" }); go("b", { ok: true }); go("a", { ok: true, line: "second" }); go("a", null);
  const L = B.list(); assert.equal(L.length, 2); const a = L.find((j) => j.product === "a"); assert.equal(a.name, "AlmiOET"); assert.equal(a.runs, 3); assert.equal(a.running, true); assert.equal(L.at(-1), a); assert.equal(L.find((j) => j.product === "b").runs, 1);
  assert.equal(ended[0].name, "AlmiOET"); go("deleted", null); assert.equal(B.list().at(-1).name, null, "a product that is gone never stops a job"); B.start("update", { kind: "update", label: "Downloading the update" }); assert.equal(B.list().at(-1).name, null);
});
const panelOf = (ui) => { const c = ui.slice(ui.indexOf("const jobTitle = (j)"), ui.indexOf("function drawJobs(")).replace(/\/\* 🔴 RR-372[\s\S]*?const jobStops/, "const jobStops").replace(/let DOWN = 0[^\n]*\n/, ""); return new Function("esc", `${c}; return jobsPanel;`)((s) => String(s ?? "").replace(/</g, "&lt;")); };
const V = (name, label, o = {}) => ({ key: `${name}:${label}`, product: name, name, label, kind: "make", runs: 1, done: 12, of: 40, unit: "pages", what: "Reading", running: true, ok: null, line: null, seconds: 300, ago: null, percent: 30, canClose: true, ...o });
const five = [V("AlmiOET", "Autopilot: one cycle", { runs: 3 }), V("AlmiOET", "Making your pages"), V("AlmiOET", "Checking your site"), V("AlmiPTE", "Making your pages"), V("AlmiPTE", "Improving your pages with Google's results")];
test("1 + 3 · the bar: one line when closed; opened, every job with its product and run count; what it promises about a notice follows the setting", () => {
  const P = panelOf(UI), shut = P(five), open = P(five, { open: true, mode: "important" });
  assert.match(shut, /5 jobs running/); assert.match(shut, /aria-expanded="false"/); assert.ok(!shut.includes("jobcard"), "closed, it is one line"); assert.match(shut, /AlmiOET — Autopilot: one cycle/);
  assert.equal(open.split('class="jobcard"').length - 1, 5); for (const j of five) assert.ok(open.includes(`<b>${j.name} — ${j.label}</b>`), j.key); assert.match(open, /run 3</); assert.equal(open.split("data-jobruns").length - 1, 1); assert.match(open, />Close</);
  assert.match(open, /only if something fails or needs you/); assert.match(P(five, { open: true, mode: "all" }), /you get a notification when it is done\./); assert.match(P(five, { open: true, mode: "off" }), /Notifications are off/);
  assert.match(P([V("AlmiOET", "Checking your site", { running: false, ok: false, ago: 2, line: "No answer." }), five[1]]), /! AlmiOET — Checking your site: No answer\./, "a failure is said on the closed bar"); assert.equal(P([V("a", "b", { running: false, ok: true, ago: 9 })]), ""); assert.equal(P([]), "");
});

/* ── the real app: the setting is kept and decides what goes out ── */
const inApp = async (config, fn) => {
  const dir = mkdtempSync(join(tmpdir(), "rr501-")); writeFileSync(join(dir, "config.json"), JSON.stringify({ testSecretsInMemory: true, testOffline: true, almiSeoSync: false, updateChannelUrl: "http://127.0.0.1:9/", licenceUrl: "http://127.0.0.1:9/", tourSeen: true, weeklyFirstMs: 864e5, testNoticeFile: true, testNoticeMs: 1500, testLongSeconds: 0, ...config }));
  const { productStore } = await import("../desktop/products.mjs"), st = productStore(dir); st.setCompany({ name: "Co", site: "https://example.org", logoFile: null });
  const ids = ["AlmiOne", "AlmiTwo"].map((name, i) => { const site = `https://${i}.example.org`, a = st.create({ name, site }), s = st.read(a.id); s.started = true; s.setup.product = { name, site, what: "A product.", subject: "Pet Insurance", cta: { label: "Try it", href: `${site}/signup` } }; st.write(a.id, s); writeFileSync(join(dir, "products", a.id, "check.json"), JSON.stringify({ on: new Date().toISOString(), score: 50, areas: [], pagesRead: 1 })); const on = new Date().toISOString(); writeFileSync(join(dir, "products", a.id, "site-read.json"), JSON.stringify({ ok: true, origin: site, start: site, on, readOn: on, pages: [{ url: `${site}/`, title: name, h1: name, h2: [], qa: [], facts: [], lead: [], prices: [], text: name }], shell: { header: "<header data-site-shell>x</header>", footer: "<footer data-site-shell>x</footer>", head: "" } })); return a.id; });
  const boot = async () => { rmSync(join(dir, "run.json"), { force: true }); const p = spawn(process.execPath, [join(REPO, "desktop", "main.mjs"), `--data=${dir}`], { stdio: "ignore", windowsHide: true }); for (let i = 0; i < 200 && !existsSync(join(dir, "run.json")); i++) await new Promise((r) => setTimeout(r, 100)); assert.ok(existsSync(join(dir, "run.json")), "the app did not start"); return { p, url: `http://127.0.0.1:${JSON.parse(readFileSync(join(dir, "run.json"), "utf8")).port}` }; };
  let A = await boot(); const call = async (u, o) => (await fetch(A.url + u, o ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) } : {})).json(), end = () => new Promise((r) => { A.p.once("exit", r); A.p.kill(); });
  try { return await fn({ ids, call, url: () => A.url, again: async () => { await end(); A = await boot(); }, told: () => (existsSync(join(dir, "notices-test.jsonl")) ? readFileSync(join(dir, "notices-test.jsonl"), "utf8").trim().split("\n").map((x) => JSON.parse(x)) : []) }); }
  finally { await end(); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test("2 · IN THE APP: default, off and all are kept over a restart; two failed jobs of two products are told once, with both names; off tells nothing", { timeout: 120000 }, () => inApp({}, async ({ ids, call, again, told }) => {
  assert.equal((await call("/api/notices")).mode, "important"); assert.ok((await call("/api/notices", { mode: "loud" })).refused); assert.equal((await call("/api/jobs")).notices, "important");
  const both = async (path, o, kind) => { await Promise.all(ids.map((id) => call(`/api/products/${id}/${path}`, o))); for (let i = 0; i < 200; i++) { const jobs = (await call("/api/jobs")).jobs.filter((j) => j.kind === kind); if (jobs.length >= 2 && !jobs.some((j) => j.running)) return jobs; await wait(100); } throw new Error(`the jobs did not end: ${JSON.stringify((await call("/api/jobs")).jobs)}`); };
  const make = () => both("do", { what: "create-pages" }, "make"), check = () => both("check", {}, "check"), quiet = () => wait(2500);
  const made = await make(); assert.deepEqual(made.map((j) => j.name).sort(), ["AlmiOne", "AlmiTwo"]); assert.ok(made.every((j) => j.ok), JSON.stringify(made)); await quiet(); assert.deepEqual(told(), [], "jobs that went well were told by default");
  const bad = await check(); assert.ok(bad.every((j) => j.ok === false), JSON.stringify(bad)); await quiet(); assert.equal(told().length, 1, JSON.stringify(told())); assert.equal(told()[0].title, "2 jobs failed"); assert.match(told()[0].line, /AlmiOne — Checking your site/); assert.match(told()[0].line, /AlmiTwo — Checking your site/);
  assert.equal((await call("/api/notices", { mode: "off" })).mode, "off"); await again(); assert.equal((await call("/api/notices")).mode, "off", "the choice was lost with a restart");
  await check(); const twice = await check(); assert.equal(twice.length, 2, "a repeated run is a second entry"); assert.ok(twice.every((j) => j.runs === 2), JSON.stringify(twice)); await quiet(); assert.equal(told().length, 1, "a notification came although they are off");
  assert.equal((await call("/api/notices", { mode: "all" })).mode, "all"); await make(); await quiet(); assert.equal(told().length, 2); assert.equal(told()[1].title, "2 jobs finished");
}));

/* ── 1 · in a real browser: nothing lies under the bar ── */
let browser = null, why = null; try { const { chromium } = await import("playwright-core"); for (const channel of ["msedge", "chrome"]) { try { browser = await chromium.launch({ channel, headless: true }); break; } catch (e) { why = `no Edge or Chrome here (${String(e.message).split("\n")[0].slice(0, 80)})`; } } } catch { why = "playwright-core is not installed here"; }
/* every button of the page, scrolled into sight, is itself at its own centre: nothing lies over it */
const covered = (page) => page.evaluate(() => { const bar = document.querySelector("#jobbar"), out = []; for (const e of document.querySelectorAll("button,a,input,select,summary")) { if (bar.contains(e) || !e.checkVisibility() || e.disabled) continue; for (const block of ["end", "start"]) { e.scrollIntoView({ block, behavior: "instant" }); const r = e.getBoundingClientRect(), b = bar.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; if (r.bottom > b.top + 1 && r.top < b.bottom && document.elementsFromPoint(r.left + r.width / 2, Math.min(r.bottom - 2, innerHeight - 1)).some((x) => bar.contains(x))) out.push(e.textContent.trim().slice(0, 40)); } } return out; });
const layout = (fault = null) => inApp({}, async ({ url }) => {
  for (const [width, height] of [[430, 900], [1280, 820], [360, 640]]) {
    const ctx = await browser.newContext({ viewport: { width, height } }), page = await ctx.newPage();
    if (fault) await page.route((u) => u.pathname === "/", async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: once(await x.text(), ...fault) }); });
    await page.route("**/api/jobs", (r) => r.fulfill({ json: { version: null, jobs: five, notices: "important", ai: null, crash: null } }));
    await page.goto(url()); await page.waitForSelector("#jobbar .jobline"); await page.waitForSelector("#navapp");
    const h = () => page.evaluate(() => Math.round(document.querySelector("#jobbar").getBoundingClientRect().height)); assert.ok((await h()) <= 60, "closed, the bar is one slim line"); assert.deepEqual(await covered(page), [], `closed at ${width}: buttons under the bar`);
    await page.click("[data-jobtoggle]"); assert.equal(await page.locator("#jobbar .jobcard").count(), 5); assert.ok((await h()) <= height * 0.46); assert.deepEqual(await covered(page), [], `open at ${width}: buttons under the bar`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.querySelector("#page").scrollWidth > document.querySelector("#page").clientWidth), false, "sideways scroll");
    await page.focus("[data-jobtoggle]"); await page.keyboard.press("Escape"); assert.equal(await page.locator("#jobbar .jobcard").count(), 0, "Escape closes it"); assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute("data-jobtoggle")), true, "the keyboard lost its place"); await page.keyboard.press("Enter"); assert.equal(await page.locator("#jobbar .jobcard").count(), 5);
    await page.evaluate(() => { document.activeElement.blur(); document.querySelector("#page").scrollTop = 0; }); await page.keyboard.press("End"); await page.waitForFunction(() => document.querySelector("#page").scrollTop > 0, null, { timeout: 5000 });
    await page.click("#navapp"); await page.waitForSelector("#notices"); assert.equal(await page.isChecked('#notices input[value="important"]'), true); await page.check('#notices input[value="off"]'); await page.waitForFunction(() => /Saved/.test(document.querySelector("#noticemsg").textContent)); assert.equal((await (await fetch(`${url()}/api/notices`)).json()).mode, "off"); await page.check('#notices input[value="important"]'); await page.waitForFunction(async () => (await (await fetch("/api/notices")).json()).mode === "important"); await ctx.close();
  }
});
test("1 · IN A BROWSER, at 430, 1280 and 360 px with 5 jobs of 2 products: no button lies under the bar, closed or open; Escape, Enter and End work; the setting is one click", { skip: browser ? false : why, timeout: 180000 }, () => layout());
test("1 · RED: a bar that floats over the page covers buttons", { skip: browser ? false : why, timeout: 120000 }, () => red(() => layout(["#jobbar{flex:0 0 auto;", "#jobbar{position:fixed;left:0;right:0;bottom:0;"]), /buttons under the bar/));
test.after(() => browser?.close());
