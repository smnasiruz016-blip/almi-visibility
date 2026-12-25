/**
 * 🔴 RR-386 · AUTOPILOT ("the client wants to enter his product and go to sleep"). One switch per product: AUTOPILOT or SHOW ME FIRST
 * (today's behaviour; every new product starts there; one press turns autopilot off). One cycle, on a schedule, nobody pressing anything:
 *   1 answers (Q&A LAW §2 ladder, the noindex pages that need the FEWEST answers first; free steps first, paid inside the caps)
 *   2 truth pass on every new line (LAW §4; unchecked lines stay hidden)
 *   3 rebuild what changed (a page that reaches 6 real Q&A loses its noindex by itself)
 *   4 new pages from "topics others have pages on and we do not" (made the same way; noindex until they have enough answers)
 *   5 publish gate (LAW §5B + the RR-385 link guard): what fails is held, with its reason
 *   6 go live by itself (desktop/go-live.mjs: preview → scan → merge → production)
 *   7 live scan (desktop/site-scan.mjs)
 *   8 tell Google and Bing (the sitemap the site really serves; IndexNow where the site allows it; Search Console where connected)
 *   9 links (RR-429): once a week up to 10 real link ideas, one honest e-mail each as a Gmail DRAFT (never sent), listings, results
 *  10 report: every cycle saved; once a week a short report naming no data source
 * MONEY (owner rule, notes item 7): before a paid job the WHOLE job's cost is worked out. Show me first: shown once ("This job: about $X.
 * Your limit leaves $Y."). Autopilot: it never starts a part it cannot finish inside the budget — it runs the part that fits and leaves the
 * rest for next month; a job never stops halfway asking for more. The limit is the client's Monthly AI limit; code never raises it.
 * This module is the cycle's ORDER and its record; main.mjs hands in each step (the app's own functions), so the desktop app and the
 * server's runner run the very same cycle.
 */
export const AP_FILE = "autopilot.json", AP_RUNS = "autopilot-runs.json", AP_WEEKLY = "autopilot-weekly.json";
export const MODES = Object.freeze({ AUTO: "autopilot", REVIEW: "review" });
export const EVERY_MS = 24 * 3600 * 1000; // once a day (what the current hosting allows without an upgrade)
export const STEPS = Object.freeze([
  /* new pages are approved FIRST, so this same cycle makes them (the first real proof approved 40 after the pages were made: made only a day later) */
  ["newPages", "New pages"], ["answers", "Find answers"], ["truth", "Check every new line"], ["rebuild", "Rebuild the pages that changed"],
  ["gate", "Publish gate"], ["goLive", "Go live"], ["liveScan", "Scan the live site"], ["engines", "Tell Google and Bing"], ["links", "Links"] /* RR-429: once a week the real search; every day the same numbers */, ["report", "Report"],
].map(([key, name]) => Object.freeze({ key, name })));
/* 🔴 RR-474b: the steps that work with the client's AI, and the steps that stand on their result: with a refused key neither runs */
export const AI_STEPS = Object.freeze(["newPages", "answers", "truth", "links"]), AFTER_AI = Object.freeze(["rebuild", "gate", "goLive", "engines"]);
export const NOT_CHECKED = "Not run: without your AI the new lines could not be checked, so nothing was changed on your site.";

export const apState = (raw) => ({ mode: raw?.mode === MODES.AUTO ? MODES.AUTO : MODES.REVIEW, since: raw?.since ?? null, last: raw?.last ?? null, next: raw?.next ?? null, lease: raw?.lease ?? null, server: raw?.server ?? null });
export const isDue = (st, now = Date.now()) => st.mode === MODES.AUTO && (!st.last?.on || now - Date.parse(st.last.on) >= EVERY_MS - 5 * 60000) && !(st.lease && Date.parse(st.lease.until) > now);

/**
 * 🔴 RR-474b (owner, 19 Dec: "today 4 ran together") · ONE CYCLE AT A TIME IN THE WHOLE APP. The lock was one per product, and the timer started
 * every due product at once. A second start for the same product joins the running one; for another product it is refused, in plain words.
 */
export function oneCycle({ nameOf = (id) => id } = {}) {
  let now = null;
  return Object.freeze({
    busy: () => (now ? { id: now.id, name: nameOf(now.id) } : null),
    running: (id) => now?.id === id,
    ask: (id) => (!now ? { ok: true } : now.id === id ? { ok: false, joined: true, line: `A cycle for ${nameOf(id)} is already running: you are following it. No second one was started.` } : { ok: false, other: now.id, line: `Autopilot is working on ${nameOf(now.id)} now. Only one cycle runs at a time: ${nameOf(id)} can start when it is done.` }),
    /** taken at once, before anything is waited for; false = someone else has it */
    take(id) { if (now) return false; let done; const ended = new Promise((r) => { done = r; }); now = { id, ended, done }; return true; },
    release(id, result = null) { if (now?.id !== id) return; const d = now.done; now = null; d(result); },
    /** the running cycle's end, for one who joined it */
    ended: (id) => (now?.id === id ? now.ended : Promise.resolve(null)),
  });
}
/** which due product goes next: the one that waited longest (its last cycle, or its last try when that broke off) */
export const nextDue = (rows, now = Date.now()) => rows.filter((r) => isDue(r.st, now) || r.again === true).sort((a, b) => Math.max(Date.parse(a.st.last?.on ?? 0) || 0, a.tried ?? 0) - Math.max(Date.parse(b.st.last?.on ?? 0) || 0, b.tried ?? 0))[0] ?? null;

/** the whole job's cost, before it starts: paid parts in order; the parts that fit the budget left, the rest named for next month */
export function costPlan(parts, leftUsd) {
  let left = Math.max(0, Number(leftUsd) || 0); const run = [], later = [];
  for (const p of parts) { const usd = Math.max(0, Number(p.usd) || 0); if (usd === 0 || usd <= left + 1e-9) { run.push(p); left -= usd; } else if (p.divisible && p.unitUsd > 0 && left >= p.unitUsd) { const n = Math.floor(left / p.unitUsd); run.push({ ...p, usd: n * p.unitUsd, units: n, partial: true }); later.push({ ...p, name: `the rest of ${p.name}`, usd: usd - n * p.unitUsd, units: (p.units ?? 0) - n }); left -= n * p.unitUsd; } else later.push(p); }
  const total = parts.reduce((t, p) => t + (Number(p.usd) || 0), 0), runUsd = run.reduce((t, p) => t + (Number(p.usd) || 0), 0);
  return { total: round(total), runUsd: round(runUsd), left: round(leftUsd), run, later, fits: later.length === 0,
    line: `This job: about $${total.toFixed(2)}. Your limit leaves $${Math.max(0, Number(leftUsd) || 0).toFixed(2)}.${later.length ? ` It runs the part that fits now (about $${runUsd.toFixed(2)}); the rest (${later.map((p) => p.name).join(", ")}, about $${round(total - runUsd).toFixed(2)}) waits for next month.` : ""}` };
}
const round = (x) => Math.round((Number(x) || 0) * 10000) / 10000;

/**
 * 🔴 26 Dec 2026 · A DRY CYCLE (the runner's --dry): the same cycle on a copy of the product's data, with nothing going out. The steps that write
 * outside the copy are replaced here, and the app of a dry cycle holds no publishing key at all (dryKeys): it could not publish if it tried.
 */
export const DRY_LINE = "Dry run: nothing was sent.";
export const drySteps = (steps) => ({ ...steps, ...Object.fromEntries(["gate", "goLive", "engines", "links"].map((k) => [k, async () => ({ ok: true, line: DRY_LINE })])) });
export const dryKeys = (keys, allowed) => { const may = (n) => allowed.includes(n), none = Object.freeze({ saved: false, where: "not used in a dry run", ends: null }); return Object.freeze({ available: keys.available, where: keys.where, get: (n) => (may(n) ? keys.get(n) : null), sources: (n) => (may(n) ? keys.sources(n) : []), status: (n) => (may(n) ? keys.status(n) : none), set: () => ({ ok: false, why: DRY_LINE }), remove: () => ({ ok: true }) }); };

/**
 * One cycle. steps: { [key]: async (ctx) => { ok, line, usd?, held?: [{ url, why }], data? } }; estimate: async () => [{ name, usd, divisible?, unitUsd?, units? }];
 * budget: { left } (the Monthly AI limit minus this month's spend); approved: the client's one yes (Show me first) — Autopilot needs none.
 */
export async function runCycle({ mode, steps, estimate, budget, approved = false, save = () => {}, now = () => Date.now(), where = "app", aiStop = () => null }) {
  const cycle = { on: new Date(now()).toISOString(), where, mode, steps: [], usd: 0 };
  const cost = costPlan(await estimate().catch(() => []), budget.left); cycle.cost = { total: cost.total, run: cost.runUsd, left: cost.left, line: cost.line, later: cost.later.map((p) => p.name) };
  if (mode !== MODES.AUTO && !approved) return { ...cycle, ok: false, waiting: true, line: `${cost.line} Press Start to run it.` };
  const ctx = { cost, allowUsd: cost.runUsd, results: {}, startedOn: cycle.on };
  for (const s of STEPS) {
    const ai = AI_STEPS.includes(s.key); if (ai || AFTER_AI.includes(s.key)) cycle.aiStopped ??= aiStop() ?? undefined;
    if (cycle.aiStopped && (ai || AFTER_AI.includes(s.key))) { cycle.steps.push({ key: s.key, name: s.name, ok: false, notRun: true, line: ai ? cycle.aiStopped : NOT_CHECKED }); save(cycle); continue; }
    const fn = steps[s.key]; if (!fn) { cycle.steps.push({ key: s.key, name: s.name, ok: true, skipped: true, line: "Not for this site." }); continue; }
    const t0 = now(); let r;
    try { r = await fn(ctx); } catch (e) { r = { ok: false, line: `Stopped by an error: ${String(e?.message ?? e).slice(0, 160)}` }; }
    /* refused while this step was at work: what it counted is not a result */
    if (ai) { const stop = aiStop(); if (stop) { cycle.aiStopped = stop; r = { ...r, ok: false, line: stop }; } }
    ctx.results[s.key] = r; cycle.usd = round(cycle.usd + (Number(r?.usd) || 0));
    cycle.steps.push({ key: s.key, name: s.name, ok: r?.ok !== false, line: r?.line ?? "", seconds: Math.round((now() - t0) / 1000), ...(r?.usd ? { usd: round(r.usd) } : {}), ...(r?.held?.length ? { held: r.held.slice(0, 200) } : {}), ...(r?.data ? { data: r.data } : {}) });
    save(cycle);
    if (r?.stopCycle) break; /* a step that must not be followed (the go-live refused): the rest waits for the next cycle */
  }
  cycle.ok = cycle.steps.every((x) => x.ok); cycle.done = new Date(now()).toISOString(); save(cycle);
  return cycle;
}

/** RR-429 · the week's Links section, from the LAST links step of the week (the same numbers the app and the phone page show) */
export function linksWeek(week) {
  const n = [...week].reverse().map((r) => r.steps?.find((x) => x.key === "links")?.data).find(Boolean); if (!n) return null;
  return `Links: ${n.foundThisWeek} idea${n.foundThisWeek === 1 ? "" : "s"} found, ${n.waitingInGmail} draft${n.waitingInGmail === 1 ? "" : "s"} waiting in your Gmail (you send them yourself), ${n.listingsDone} of ${n.listingsTotal} listings done, ${n.won} link${n.won === 1 ? "" : "s"} won so far${n.linkingSites != null ? `; ${n.linkingSites} sites link to you (${String(n.measuredOn).slice(0, 10)})` : ""}.`;
}
/** the weekly report: pages added, pages now in Google, pages held and why, money against the budget — NO data source named */
export function weeklyReport(runs, { since, now = Date.now(), budget }) {
  const week = runs.filter((r) => Date.parse(r.on) >= since && Date.parse(r.on) <= now), last = week.at(-1) ?? null, step = (r, k) => r.steps?.find((x) => x.key === k);
  const added = week.reduce((n, r) => n + (Number(step(r, "newPages")?.data?.made) || 0), 0), live = week.reduce((n, r) => n + (Number(step(r, "goLive")?.data?.pages) || 0), 0), indexedNow = last ? step(last, "rebuild")?.data?.forGoogle ?? null : null, inGoogle = last ? step(last, "engines")?.data?.inGoogle ?? null : null;
  const held = new Map(); for (const r of week) for (const s of r.steps ?? []) for (const h of s.held ?? []) held.set(h.url ?? h.why, h.why);
  const usd = round(week.reduce((t, r) => t + (Number(r.usd) || 0), 0));
  const lines = [last?.aiStopped ? `ACTION NEEDED: ${last.aiStopped}` : null, `Your week (${new Date(since).toISOString().slice(0, 10)} to ${new Date(now).toISOString().slice(0, 10)}): ${week.length} cycle${week.length === 1 ? "" : "s"} ran by themselves.`,
    `Pages added: ${added}. Pages taken live: ${live}.`, indexedNow === null ? null : `Pages for Google now (6 or more checked answers): ${indexedNow}.`, inGoogle === null ? (last && step(last, "engines")?.data?.searchConsole ? "Pages in Google: Search Console gave no answer this time." /* RR-493: it was connected, and the report said to connect it */ : "Pages in Google: connect Search Console to see it.") : `Pages in Google: ${inGoogle}.`,
    held.size ? `Pages held (${held.size}): ${[...held].slice(0, 8).map(([u, w]) => `${u} — ${w}`).join("; ")}${held.size > 8 ? "; …" : ""}.` : "No page was held.",
    `Money: ${usd.toFixed(2)} this week; your monthly limit is ${Number(budget?.cap ?? 0).toFixed(2)}, ${Number(budget?.left ?? 0).toFixed(2)} left this month.`,
    linksWeek(week)].filter(Boolean);
  return { on: new Date(now).toISOString(), cycles: week.length, added, live, indexedNow, inGoogle, held: held.size, usd, text: lines.join("\n") };
}
