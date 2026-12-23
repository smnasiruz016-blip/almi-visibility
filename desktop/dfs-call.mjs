/**
 * 🔴 RR-379 (owner, 6 Nov 2026: "every kind of SEO", wave 1) · ONE WAY TO BUY FROM DATAFORSEO FOR THE NEW JOBS: app stores, local results,
 * rank tracking and Google's AI Overviews. The same switch, the same keys and the same caps as the search-results data (Settings → Search
 * results data: at most $1 a day); one ledger (dataforseo-ledger.json). Each purchase is booked with its job, so the Data screen gives
 * each job its own money line.
 *   · Refused BEFORE it is sent when the most it can cost would pass today's or this month's cap, or the job's own budget for this run.
 *   · What DataForSEO says it charged is what is booked; a refused task costs nothing.
 *   · A result already bought (same path and same task) is kept and reused free for `keepDays`; with `daily` (every check that follows a place or a
 *     score over time) only on the same day, so each day's check is a new reading. Every answer says when it was read (`on`).
 *   · App Data has no live method: a task is posted, then collected (collecting is free). Live methods answer at once.
 * Official API only (docs.dataforseo.com/v3). Nothing here reads a store page, a Google page or a map page itself.
 */
import { realUrl } from "./serp.mjs";
/** RR-493 (live proof, 20 Dec: all ten pages of a brief were "google.com/goto?…", so none could be read, and no position was found): a results
 * page's items carry the page's own address; where Google cut it short the site's own domain is kept beside the redirect */
export const realItems = (path, result) => (/^\/serp\//.test(path) ? (result ?? []).map((r) => ({ ...r, items: (r?.items ?? []).map((i) => (i?.type === "organic" && i.url ? { ...i, url: realUrl(i) } : i)) })) : result);
/** money promised to a purchase still on its way: two jobs side by side count each other's */
const PROMISED = new WeakMap();
export const DFS_BASE = "https://api.dataforseo.com/v3";
/** the most each kind of task can cost, counted BEFORE it is sent (the price DataForSEO reports afterwards is what is booked) */
export const WORST = Object.freeze({ appTask: 0.01, mapsLive: 0.01, organicLive: 0.01, organicAiLive: 0.012, bingLive: 0.01 });
const dayOf = (iso) => String(iso).slice(0, 10), monthOf = (iso) => String(iso).slice(0, 7);
const sumOf = (ledger, p, job = null) => (ledger?.spent ?? []).filter((s) => String(s.on).startsWith(p) && (!job || s.job === job)).reduce((t, s) => t + (Number(s.cost) || 0), 0);
export const jobSpent = (ledger, job, now = new Date().toISOString()) => ({ today: sumOf(ledger, dayOf(now), job), month: sumOf(ledger, monthOf(now), job) });
/** when DataForSEO made this reading (its own time, on a results page), or null */
const madeAt = (result) => { const t = Date.parse(String(result?.[0]?.datetime ?? "").replace(/^(\S+) (\S+) ?([+-]\d\d:\d\d)$/, "$1T$2$3")); return t ? new Date(t).toISOString() : null; };
/** the day of an answer: the day it was really read */
export const readDay = (r, today) => (r?.on ? dayOf(r.on) : today);
/**
 * Until 23 Dec 2026 a kept answer (up to 7 days old) was written into the histories with the new day's date. A copy is an unmarked point (no `read`) with the
 * very same content as the real reading before it, at most 7 days after it. Copies are left out wherever a history is shown or compared; the file keeps them.
 */
export function withoutCopies(points, { key, content }) {
  const last = new Map(), out = [];
  for (const p of [...(points ?? [])].sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0))) { const k = key(p), l = last.get(k), c = JSON.stringify(content(p)); if (!p.read && l && l.c === c && (Date.parse(p.on) - Date.parse(l.on)) / 864e5 <= 7) continue; last.set(k, { c, on: p.on }); out.push(p); }
  return out;
}
const keyOf = (path, task) => `${path}|${JSON.stringify(task)}`;

/** may one more task be bought? → { ok, why } */
export function mayBuyTask(ledger, { worst, capDay, capMonth, runLeft = Infinity, promised = 0, now = new Date().toISOString() }) {
  if (!(capDay > 0 && capMonth > 0)) return { ok: false, why: "No spending cap is set for search data (Settings → Search results data)." };
  const day = sumOf(ledger, dayOf(now)) + promised, month = sumOf(ledger, monthOf(now)) + promised;
  if (worst > runLeft + 1e-9) return { ok: false, why: "This run's budget is used up; the rest goes on next time." };
  if (day + worst > capDay + 1e-9) return { ok: false, why: `Today's search-data cap ($${capDay.toFixed(2)}) is reached; it goes on tomorrow.` };
  if (month + worst > capMonth + 1e-9) return { ok: false, why: `This month's search-data cap ($${capMonth.toFixed(2)}) is reached.` };
  return { ok: true, why: null };
}

/** DataForSEO's documented answer → { ok, cost, result, why, id } for ONE task */
export function taskOf(answer) {
  if (!answer || answer.status_code !== 20000) return { ok: false, cost: 0, result: null, why: `DataForSEO refused (${answer?.status_code ?? "no answer"}${answer?.status_message ? `: ${answer.status_message}` : ""}).` };
  const t = (answer.tasks ?? [])[0];
  if (!t) return { ok: false, cost: 0, result: null, why: "DataForSEO gave no task back." };
  const cost = Number(t.cost ?? answer.cost) || 0;
  if (t.status_code === 20000) return { ok: true, cost, result: t.result ?? [], id: t.id ?? null, why: null };
  if (t.status_code === 20100) return { ok: true, cost, result: null, id: t.id ?? null, queued: true, why: null };
  /* RR-493: "No Search Results" is an answer (nobody stands there), never a failure */
  if (t.status_code === 40102) return { ok: true, cost, result: [], id: t.id ?? null, why: null };
  if (t.status_code === 40601 || t.status_code === 40602) return { ok: false, cost, result: null, id: t.id ?? null, waiting: true, why: "still in DataForSEO's queue" };
  return { ok: false, cost, result: null, id: t.id ?? null, why: `DataForSEO refused this task (${t.status_code}${t.status_message ? `: ${t.status_message}` : ""}).` };
}
/** every item of a result, flat (types kept) */
export const itemsOf = (result) => (result ?? []).flatMap((r) => r?.items ?? []);

/**
 * a buyer for one job. ledger: the shared DataForSEO ledger (the caller saves it); creds: { login, password } read only when sending;
 * settings: { on, capDay, capMonth }; runBudget: the most this run may spend; fetchImpl injected (tests use documented answers only).
 */
export function dfsBuyer({ job, ledger, save = () => {}, creds, settings, runBudget = Infinity, fetchImpl = (u, i) => fetch(u, { ...i, signal: AbortSignal.timeout(60000) }), now = () => new Date().toISOString(), keepDays = 7, daily = false, base = DFS_BASE, waitMs = 120000, everyMs = 10000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  let spentRun = 0, oldest = null;
  const isToday = (iso) => dayOf(iso) === dayOf(now()), seen = (on) => { if (!oldest || on < oldest) oldest = on; return on; };
  const off = () => (settings?.on !== true ? "Search-results data is switched off (Settings → Search results data). Nothing was bought." : !creds?.login?.() || !creds?.password?.() ? "No DataForSEO login is saved (Settings → Search results data). Nothing was bought." : null);
  const auth = () => `Basic ${Buffer.from(`${creds.login()}:${creds.password()}`).toString("base64")}`;
  const call = async (path, body, method = "POST") => { try { const r = await fetchImpl(`${base}${path}`, { method, headers: { authorization: auth(), "content-type": "application/json" }, ...(method === "POST" ? { body: JSON.stringify(body) } : {}) }); return await r.json().catch(() => ({ status_code: r.status })); } catch { return null; } };
  const kept = (path, task) => { const k = ledger.jobCache?.[keyOf(path, task)]; return k && (daily ? isToday(k.on) : (Date.parse(now()) - Date.parse(k.on)) / 864e5 <= keepDays) ? k : null; };
  const keep = (path, task, result, on = now()) => { (ledger.jobCache ??= {})[keyOf(path, task)] = { on, result }; };
  const book = (cost, what) => { spentRun += cost; (ledger.spent ??= []).push({ on: now(), cost, what, job }); };
  const gate = (worst) => { const o = off(); if (o) return { ok: false, why: o, off: true }; return mayBuyTask(ledger, { worst, capDay: settings.capDay, capMonth: settings.capMonth, runLeft: runBudget - spentRun, promised: PROMISED.get(ledger) ?? 0, now: now() }); };
  const promise = async (worst, go) => { PROMISED.set(ledger, (PROMISED.get(ledger) ?? 0) + worst); try { return await go(); } finally { PROMISED.set(ledger, Math.max(0, (PROMISED.get(ledger) ?? 0) - worst)); } };
  const buyerOf = Object.freeze({
    get spent() { return spentRun; },
    /** the day of the OLDEST answer this run used: the date a table made from several answers may carry */
    get readOn() { return oldest ? dayOf(oldest) : null; },
    off,
    /** a live method: answered at once. → { ok, result, cost, fromKept, why }; fresh: asked again although the same was asked before (an assistant answers differently each time) */
    async live(path, task, { worst, what, fresh = false }) {
      const k = fresh ? null : kept(path, task); if (k) return { ok: true, result: k.result, cost: 0, fromKept: true, on: seen(k.on) };
      const g = gate(worst); if (!g.ok) return { ok: false, why: g.why, off: g.off === true };
      const t = await promise(worst, async () => taskOf(await call(path, [task]))); t.result = realItems(path, t.result); book(t.cost, what); if (t.ok && !fresh) keep(path, task, t.result); save(ledger);
      return { ok: t.ok, result: t.result, cost: t.cost, why: t.why, ...(t.ok ? { on: seen(now()) } : {}) };
    },
    /** a free list (no purchase, no cap): the models an assistant offers. → [] when there is no answer */
    async list(path) { if (off()) return []; const t = taskOf(await call(path, null, "GET")); return t.ok ? t.result ?? [] : []; },
    /** a standard-queue method (App Data): post, then collect (free) for at most waitMs. → { ok, result, cost, fromKept, why, later } */
    async queued(pathBase, task, { worst, what, waitMs: wait = waitMs, getPath = "/task_get/advanced/" /* Business Data reviews: "/task_get/" (docs.dataforseo.com, RR-379 proof: 40400 on /advanced) */, fresh = false /* RR-382: the daily review watch must read today's reviews, never the 7-day copy */ }) {
      const waitMs0 = wait;
      const k = fresh ? null : kept(pathBase, task); if (k) return { ok: true, result: k.result, cost: 0, fromKept: true, on: seen(k.on) };
      const pending = ledger.jobPending?.[keyOf(pathBase, task)];
      let id = pending?.id ?? null, cost = 0, bought = pending?.on ?? now(), older = null;
      /* an answer bought on an earlier day and not collected then: it is that day's reading (`older`), never today's; today's is asked for now */
      if (id && daily && !isToday(pending.on)) {
        const g = taskOf(await call(`${pathBase}${getPath}${id}`, null, "GET")), on = madeAt(g.result) ?? pending.on; g.result = realItems(pathBase, g.result);
        if (g.ok && g.result) { delete ledger.jobPending[keyOf(pathBase, task)]; if (isToday(on)) { keep(pathBase, task, g.result, on); save(ledger); return { ok: true, result: g.result, cost, on: seen(on) }; } older = { on, result: g.result }; save(ledger); }
        id = null; bought = now();
      }
      const also = older ? { older } : {};
      if (!id) {
        const g = gate(worst); if (!g.ok) return { ok: false, why: g.why, off: g.off === true, ...also };
        const t = await promise(worst, async () => taskOf(await call(`${pathBase}/task_post`, [task]))); cost = t.cost; book(t.cost, what);
        if (!t.ok || !t.id) { save(ledger); return { ok: false, why: t.why ?? "DataForSEO took no task.", cost, ...also }; }
        id = t.id; (ledger.jobPending ??= {})[keyOf(pathBase, task)] = { id, on: now() }; save(ledger);
      }
      for (let waited = 0; waited <= waitMs0; waited += everyMs) {
        const g = taskOf(await call(`${pathBase}${getPath}${id}`, null, "GET")); g.result = realItems(pathBase, g.result);
        if (g.ok && g.result) { delete ledger.jobPending[keyOf(pathBase, task)]; const on = madeAt(g.result) ?? bought; keep(pathBase, task, g.result, on); save(ledger); return { ok: true, result: g.result, cost, on: seen(on), ...also }; }
        if (!g.waiting && !g.queued) { delete ledger.jobPending[keyOf(pathBase, task)]; save(ledger); return { ok: false, why: g.why, cost, ...also }; }
        if (everyMs <= 0 || waited + everyMs > waitMs0) break; await sleep(everyMs);
      }
      return { ok: false, later: true, cost, why: "DataForSEO is still working on it; it is collected free next time.", ...also };
    },
    /**
     * RR-493 (live, 20 Dec: fifty words on two engines waited one after another, longer than the screen could wait): many tasks of one kind — each posted
     * once, then all asked for together, round after round, for at most totalMs in all; what is not ready is collected free next time.
     */
    async many(pathBase, tasks, { worst, what = () => "", totalMs = 150000, at = 6, getPath } = {}) {
      const out = new Array(tasks.length).fill(null), until = Date.now() + totalMs; let left = tasks.map((_, i) => i), stop = null;
      for (;;) {
        const next = []; let k = 0;
        await Promise.all(Array.from({ length: Math.min(at, left.length) }, async () => { while (k < left.length) { const i = left[k++]; if (stop) { out[i] = stop; continue; } const r = await buyerOf.queued(pathBase, tasks[i], { worst, what: what(tasks[i]), waitMs: 0, ...(getPath ? { getPath } : {}) }); out[i] = out[i]?.older && !r.older ? { ...r, older: out[i].older } : r; if (r.later) next.push(i); else if (!r.ok && (r.off || /cap|budget/i.test(r.why ?? ""))) stop = r; } }));
        left = next; if (!left.length || everyMs <= 0 || Date.now() + everyMs > until) return out; await sleep(everyMs);
      }
    },
  });
  return buyerOf;
}
