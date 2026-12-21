/**
 * RR-493 · ALERTS (RNK-04, BL-03, WEB-15, WEB-16, REP-05): what got worse between the last two measurements, for the Issues list.
 * Only kept measurements are compared, and only like with like; nothing is bought or read here. An alert closes by itself when the next
 * measurement no longer shows it (issuesMerge).
 */
import { rankDrops } from "./rank-track.mjs";
import { mentionRates } from "./ai-visibility.mjs";
import { compareScans } from "./site-tools.mjs";
import { hostOf } from "./links-autopilot.mjs";

export const WATCH = Object.freeze({ places: 5, mentionsDown: 20, minRuns: 10 });
export function worseOf({ read }) {
  const out = [], say = (source, what, where, step, sample = []) => out.push({ source, what, where, step, sample: sample.slice(0, 8) });
  const h = read("rank-history.json"); if (h?.points?.length) { const drops = rankDrops(h, WATCH.places); if (drops.length) say("rank", `${drops.length} search${drops.length === 1 ? "" : "es"} fell ${WATCH.places} places or more since the check before`, "Your place on Google", "Open the search, look at who moved above you, and improve your page for it.", drops.map((x) => `${x.keyword} (${x.country}): ${x.was} → ${x.rank ?? "not in the first 30"}`)); }
  const links = read("seo-backlinks.json"), gone = (links?.looked?.rows ?? []).filter((r) => r.now === "the link is gone"); if (gone.length) say("links", `${gone.length} link${gone.length === 1 ? "" : "s"} to your site ${gone.length === 1 ? "is" : "are"} gone (the page${gone.length === 1 ? " was" : "s were"} opened)`, "Backlinks", "If the link helped their readers, ask the site why it went.", gone.map((r) => hostOf(r.page) ?? r.page));
  const runs = (read("seo-aiv.json")?.runs ?? []).filter((r) => r.rows?.length), last = runs.at(-1); if (last) { const before = runs.slice(0, -1).filter((r) => (r.country ?? "us") === (last.country ?? "us")).at(-1); if (before) { /* the same questions at the same assistants, both times */
    const key = (r) => `${r.engine}|${r.question}`, A = new Set(before.rows.map(key)), B = new Set(last.rows.map(key)), a = mentionRates(before.rows.filter((r) => B.has(key(r)))).all, b = mentionRates(last.rows.filter((r) => A.has(key(r)))).all; if (a.runs >= WATCH.minRuns && b.runs >= WATCH.minRuns && a.named - b.named >= WATCH.mentionsDown) say("AI", `AI assistants named you in ${b.named}% of answers; it was ${a.named}% the time before`, "AI search visibility", "Open the questions you are missing and give each its page."); } }
  const scans = read("site-scans.json") ?? []; if (scans.length > 1) { const c = compareScans(scans.at(-2), scans.at(-1)), bad = c.fresh.filter((x) => x.severity === "high" || x.severity === "critical"); if (bad.length) say("site", `${bad.length} serious new problem${bad.length === 1 ? "" : "s"} on your site since the check before`, "Your site over time", "Open the list: each problem has its fix.", bad.map((x) => x.line)); if (c.gone.length) say("site", `${c.gone.length} page${c.gone.length === 1 ? "" : "s"} no longer found on your site`, "Your site over time", "If this was not planned, put the page back; if it was, send its address to the nearest page.", c.gone); }
  return out;
}
