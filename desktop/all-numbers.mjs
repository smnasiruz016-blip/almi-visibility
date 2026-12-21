/**
 * RR-492 REP-01 + REP-03 · EVERY MODULE'S NUMBER IN ONE TABLE. Only what the product's own files hold: each row says what it is, the number,
 * whether it was measured or estimated, where it came from and on which day. A module never run says "not run yet", never zero.
 */
import { mentionRates } from "./ai-visibility.mjs";
const day = (x) => (x ? String(x).slice(0, 10) : "–");
export function numbersOf({ read, keywords = () => 0 }) {
  const rows = [], add = (what, number, kind, source, on) => rows.push(number === null || number === undefined || number === "" ? { what, number: "not run yet", kind: "–", source: "–", on: "–" } : { what, number: String(number), kind, source, on: day(on) });
  const c = read("check.json", null), sc = read("search-console.json", null), hist = read("search-history.json", null), tech = read("seo-tech.json", null), rk = read("seo-rank.json", null), rh = read("rank-history.json", null), aiv = read("seo-aiv.json", null), bl = read("seo-backlinks.json", null)?.check, aso = read("seo-aso.json", null), one = read("seo-onpage.json", null)?.last, yt = c?.youtube, pub = read("published.json", []) ?? [], pages = read("pages.json", null);
  add("Website score, of 100", c && (c.failed ? "check failed" : c.score), "measured", "AlmiVisibility's own check of your pages", c?.on);
  add("Clicks from Google, in the searches it lists", sc?.queries && sc.queries.reduce((a, q) => a + (q.clicks ?? 0), 0).toLocaleString("en-US"), "measured", `your Search Console, ${sc?.window ?? "last 3 months"}`, sc?.on);
  add("Times shown on Google, in the searches it lists", sc?.queries && sc.queries.reduce((a, q) => a + (q.impressions ?? 0), 0).toLocaleString("en-US"), "measured", `your Search Console, ${sc?.window ?? "last 3 months"}`, sc?.on);
  add("Weeks of positions kept", hist?.weeks?.length || null, "measured", "your Search Console", hist?.weeks?.at(-1)?.to);
  const pts = (rh?.points ?? []).filter((p) => p.on === rk?.last); add("Words in the top 10", rk?.last ? `${pts.filter((p) => p.rank && p.rank <= 10).length} of ${pts.length} positions` : null, "measured", [...new Set(pts.map((p) => p.source))].join("; ") || "rank tracking", rk?.last);
  const run = aiv?.runs?.at(-1), month = run && mentionRates(aiv.runs.filter((r) => (Date.parse(run.on) - Date.parse(r.on)) / 864e5 <= 30).flatMap((r) => r.rows)).all;
  add("AI assistants named you", month?.runs ? `in ${month.named}% of ${month.runs} runs` : null, "measured", "answers read from the assistants, last 30 days", run?.on);
  const lab = (tech?.speed ?? []).map((s) => s.score).filter((s) => typeof s === "number"); add("Page speed, lowest of your tested pages", tech ? (lab.length ? `${Math.min(...lab)} of 100` : "not measured: Google gave no result") : null, "measured (one test in Google's lab)", "Google PageSpeed Insights", tech?.on);
  add("Sites that link to you", bl?.summary?.domains ?? (bl ? "not read" : null), "measured", "DataForSEO's link index", bl?.on);
  const app = aso?.current ? aso.apps?.[aso.current] : null; add("App listing score, of 100", app?.score?.score, "measured", "AlmiVisibility's check of your store listing", app?.read);
  add("Keywords kept", keywords() || null, "searches a month are Google's estimates", "Google Keyword Planner, or the source named in each row", Object.values(read("keyword-db.json", null)?.files ?? {}).map((f) => f.on ?? f.readOn ?? f.importedOn).filter(Boolean).sort().at(-1) ?? null);
  const wr = read("seo-words.json", null), ws = wr?.sets?.[wr.current], gp = read("seo-gap.json", null)?.gap, tb = read("seo-tube.json", null);
  add("Words found in keyword research", ws?.rows?.length ?? null, "counted; the searches a month beside them are estimates", "Google Ads figures through DataForSEO Labs", ws?.on);
  add("Words competitors have and you do not", gp?.rows?.length ?? null, "counted on estimated data", "DataForSEO Labs", gp?.on);
  add("YouTube ideas", tb?.ideas?.rows?.length ?? null, "counted on the videos read", "YouTube Data API", tb?.ideas?.on);
  add("One page, one search", one && `${one.score} of 100`, "measured", "AlmiVisibility's own checks of one text", one?.on);
  add("YouTube channel score, of 100", yt?.score ?? null, "measured", "YouTube's official data, AlmiVisibility's score", c?.on);
  add("New pages ready", pages?.drafts ? pages.drafts.filter((d) => d.readyAsDraft && !d.improve).length : null, "measured", "this app", pages?.madeOn);
  add("Pages published by this app", pub.length ? pub.filter((x) => x.state === "LIVE").length : null, "measured", "this app's own record", pub.at(-1)?.on);
  return rows;
}
