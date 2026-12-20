/* RR-492 · THE RED PROOF. Run by hand: node test/helpers/rr492-faults.mjs --deliberate
 * It copies the tracked files to a temporary folder and works only there, so the repository is never broken. For each gate it puts one fault in the
 * CODE, runs that test file, and asks that the NAMED test fails on an assertion (not on a broken import). Then it puts the code back and asks for all green. */
import "./harness-gate.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", ".."), CAP = "test/rr492-capabilities.test.mjs", SITE = "test/rr492-site-health.test.mjs";
const FAULTS = [
  [CAP, "WEB-12", "desktop/page-score.mjs", "Math.round((100 * got) / total)", "50"],
  [CAP, "CNT-01", "desktop/onpage-job.mjs", "if (!a.allowed) return", "if (false) return"],
  [CAP, "CNT-02", "desktop/page-score.mjs", "add(share <= 0.06,", "add(true,"],
  [CAP, "KW-02", "desktop/keyword-insight.mjs", "(Math.log10(Math.max(1, Number(monthly))) / 6) * 45", "0"],
  [CAP, "KW-03", "desktop/keyword-insight.mjs", "if (has(t, COMPARE)) return \"commercial\";", ""],
  [CAP, "KW-01", "desktop/keyword-insight.mjs", "if (filter.questions && !q) continue;", ""],
  [CAP, "KW-01", "desktop/ui.html", "s = \"'\" + s;", ";"],
  [CAP, "AEO-01", "desktop/seo-jobs.mjs", "time <= x.setup.repeats", "time <= 1"],
  [CAP, "AEO-01", "desktop/seo-jobs.mjs", "answer: clean(a.text).slice(0, 12000), cites: (a.cites ?? []).slice(0, 20) });\n    }", "answer: clean(a.text).slice(0, 400), cites: (a.cites ?? []).slice(0, 20) });\n    }"],
  [CAP, "AEO-01", "desktop/ai-visibility.mjs", "wasRead = (r) => !r.fail && !r.none", "wasRead = () => true"],
  [CAP, "WEB-09", "desktop/seo-jobs.mjs", "score: unread.length === urls.length ? null : linesScore(lines)", "score: 100"],
  [CAP, "RNK-01", "desktop/rank-track.mjs", "device === \"mobile\" ? { device: \"mobile\", os: \"android\" } : {}", "{}"],
  [CAP, "RNK-01", "desktop/rank-track.mjs", "\"yes, and it cites you\" : \"yes, without you\"", "\"yes\" : \"yes\""],
  [CAP, "ASO-01", "desktop/aso.mjs", "filter((w) => held.has(w))", "filter(() => false)"],
  [CAP, "ASO-01", "desktop/seo-jobs.mjs", "app.ranked !== today(now)", "true"],
  [CAP, "CNT-04", "desktop/publish.mjs", "status: asDraft(target) ? \"draft\" : \"publish\"", "status: \"publish\""],
  [CAP, "INT-02", "desktop/publish.mjs", "ok = need.every((c) => can[c] === true)", "ok = true"],
  [CAP, "INT-01", "desktop/search-power.mjs", "!(now - Date.parse(sc.on) < 7 * 864e5)", "false"],
  [CAP, "PSEO-02", "desktop/page-evidence.mjs", "ok = own >= OWN_MIN || onSite(pages[i].url)", "ok = true"],
  [CAP, "PSEO-02", "desktop/page-evidence.mjs", "ok = own >= OWN_MIN || onSite(pages[i].url)", "ok = own >= OWN_MIN"],
  [CAP, "PSEO-03", "src/page/languages.mjs", "`<link rel=\"alternate\" hreflang=\"x-default\" href=\"${urlOf(\"en\")}\">`].join(\"\"); // RR-492", "].join(\"\"); // RR-492"],
  [CAP, "CNT-06", "desktop/page-evidence.mjs", "source: near[0] ?? inSection[0] ?? null", "source: \"https://x.example\""],
  [CAP, "SOC-02", "desktop/social-app.mjs", "main = vague ? w.slice(-2).join(\"\") : last", "main = last"],
  [CAP, "ECO-04", "desktop/seo-jobs-more.mjs", ", ...aiLabelled(x.write)]", "]"],
  [CAP, "REP-01", "desktop/all-numbers.mjs", "number: \"not run yet\"", "number: \"0\""],
  [CAP, "IN THE APP", "desktop/main.mjs", "keywords\\/rows|keywords\\/csv|", ""],
  [CAP, "CLAIMS", "site/home-sales.mjs", "Wake Up to New Pages.", "Wake Up to New Pages Every Day."],
  [SITE, "WEB-01 · a site of 225", "desktop/site-read.mjs", /pages: 250/, "pages: 50"],
  [SITE, "WEB-03", "desktop/site-health.mjs", "add(\"chain\"", "(() => {})(\"chain\""],
  [SITE, "WEB-04 + WEB-05", "desktop/site-health.mjs", "NEAR_COPY = 0.75", "NEAR_COPY = 1.1"],
  [SITE, "WEB-06 + WEB-07", "desktop/site-health.mjs", "add(\"noindex-header\"", "(() => {})(\"noindex-header\""],
  [SITE, "WEB-10", "desktop/site-health.mjs", "out.push({ kind: \"return\"", "[].push({ kind: \"return\""],
  [SITE, "WEB-11 + WEB-14", "desktop/site-health.mjs", "add(\"orphan\"", "(() => {})(\"orphan\""],
  [SITE, "AEO-05", "desktop/site-health.mjs", "export const aiBotAccess = (robotsTxt, path = \"/\") => AI_BOTS.map(", "export const aiBotAccess = (robotsTxt, path = \"/\") => AI_BOTS.filter((b) => b.bot !== \"GPTBot\").map("],
];
const box = mkdtempSync(join(tmpdir(), "rr492-red-"));
try {
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: REPO, encoding: "utf8", windowsHide: true, maxBuffer: 1 << 26 }).split("\n").filter((f) => f && (!f.startsWith("test/") || /rr492/.test(f)) && existsSync(join(REPO, f)));
  for (const f of files) { mkdirSync(dirname(join(box, f)), { recursive: true }); cpSync(join(REPO, f), join(box, f)); }
  const run = (t) => { const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap", t], { cwd: box, encoding: "utf8", windowsHide: true, maxBuffer: 1 << 26 }); return { red: [...r.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]), assertion: /ERR_ASSERTION/.test(r.stdout), n: Number(/^# tests (\d+)/m.exec(r.stdout)?.[1] ?? 0) }; };
  let bad = 0; for (const t of [CAP, SITE]) { const g = run(t); if (g.red.length || !g.n) { console.log(`NOT GREEN before any fault: ${t}`, g.red); bad++; } }
  for (const [t, gate, f, from, to] of FAULTS) {
    const p = join(box, f), was = readFileSync(p, "utf8"), hits = typeof from === "string" ? was.split(from).length - 1 : (was.match(from) ?? []).length; if (hits !== 1) { console.log(`✖ ${gate}: the fault did not find its place in ${f} (${hits})`); bad++; continue; }
    writeFileSync(p, was.replace(from, () => to)); const r = run(t); writeFileSync(p, was);
    const named = r.red.some((n) => n.startsWith(gate)), ok = named && r.assertion; if (!ok) bad++; console.log(`${ok ? "RED ✓" : "✖ STAYED GREEN"} ${gate} · ${f}${ok ? "" : ` · failed: ${r.red.join(" | ") || "none"}`}`);
  }
  for (const t of [CAP, SITE]) { const g = run(t); if (g.red.length) bad++; console.log(`code put back: ${t}: ${g.n} tests, ${g.red.length} fail`); }
  console.log(bad ? `${bad} problem(s)` : `All ${FAULTS.length} faults were caught by their own gate`); process.exitCode = bad ? 1 : 0;
} finally { rmSync(box, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
