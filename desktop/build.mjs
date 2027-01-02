#!/usr/bin/env node
/**
 * RR-298 C · BUILD THE WINDOWS SETUP. Stages the app (its own Node runtime, the desktop app, the engine's src/ and config/), zips it as the
 * install payload — the same zip is the update package — and compiles installer/Setup.cs with the C# compiler that ships with Windows
 * (.NET Framework 4.x csc.exe), embedding the payload. No paid tool, no download. RR-342: the Setup.exe is SIGNED when the keys folder
 * holds signing.json (desktop/sign.mjs — no secret in it); without it the Setup is UNSIGNED, so Windows shows an "unknown publisher" warning.
 *   node desktop/build.mjs --version=1.0.0 --out=<dir> --keys=<dir holding licence-public.pem and update-public.pem>
 * Writes only under --out; an existing output file is never overwritten (the build refuses).
 * 🔴 RR-365b: a build is REAL unless it says otherwise, and a REAL build refuses any key that is not the production one (desktop/production-keys.mjs), by
 * fingerprint, before it writes anything. A proof build says --test-keys: its files are named ...-TEST-KEYS, it refuses a REAL or RELEASE folder, and the release tool cannot take it.
 */
import { cpSync, mkdirSync, existsSync, writeFileSync, copyFileSync, rmSync, statSync, readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { compileSetup } from "./installer-compile.mjs";
import { readSigning, signFile } from "./sign.mjs"; // RR-342
import { keysFolderFault, packageKeysFault } from "./production-keys.mjs"; // RR-365b
import { runtimeFault } from "./runtime-pin.mjs"; // RR-372

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? null;
const VERSION = arg("version"), OUT = arg("out"), KEYS = arg("keys");
if (!/^\d+\.\d+\.\d+$/.test(VERSION ?? "") || !OUT || !KEYS) { console.error("usage: node desktop/build.mjs --version=1.0.0 --out=<dir> --keys=<dir>"); process.exit(1); }
/* 🔴 RR-365b: nothing is written before this */
const TEST_KEYS = process.argv.includes("--test-keys");
if (TEST_KEYS && /(REAL|RELEASE)/.test(resolve(OUT))) { console.error("REFUSED — a --test-keys build never goes into a REAL or RELEASE folder"); process.exit(4); }
if (!TEST_KEYS) { const fault = keysFolderFault(KEYS); if (fault) { console.error(`REFUSED — a REAL build carries only the production keys: ${fault}. Nothing was built. A proof build says --test-keys.`); process.exit(4); } }
/* 🔴 RR-372: the Node program the app ships is the pinned one. A REAL build refuses any other, before anything is written; a proof build may name the old one on purpose, to measure it */
const RUNTIME = arg("runtime") ?? process.execPath;
{ const fault = runtimeFault(RUNTIME); if (fault && !TEST_KEYS) { console.error(`REFUSED — ${fault}. Nothing was built. Name the pinned program with --runtime=<path to node.exe>.`); process.exit(5); } if (fault) console.error(`NOTE, proof build only: ${fault}`); }
const MARK = TEST_KEYS ? "-TEST-KEYS" : "";
const setupExe = join(OUT, `AlmiVisibility-Setup-${VERSION}${MARK}.exe`), packageZip = join(OUT, `AlmiVisibility-${VERSION}${MARK}.zip`);
for (const f of [setupExe, packageZip]) if (existsSync(f)) { console.error(`REFUSED — ${f} exists; a build never overwrites a file`); process.exit(2); }
const stage = join(OUT, `stage-${VERSION}`);
rmSync(stage, { recursive: true, force: true });
mkdirSync(join(stage, "runtime"), { recursive: true });
copyFileSync(RUNTIME, join(stage, "runtime", "node.exe"));
for (const d of ["src", "config"]) cpSync(join(REPO, d), join(stage, d), { recursive: true });
mkdirSync(join(stage, "desktop", "keys"), { recursive: true });
for (const f of ["main.mjs", /* RR-496 */ "out-api.mjs", "out-job.mjs", /* RR-492 */ "site-health.mjs", "live-open.mjs", "render-page.mjs", "page-score.mjs", "keyword-insight.mjs", "onpage-job.mjs", /* RR-493 */ "keyword-job.mjs", "ai-bridge.mjs", "article-extras.mjs", "language-pages.mjs", "tube-job.mjs", "site-tools.mjs", "ai-watch-job.mjs", "links-more.mjs", "aso-watch.mjs", "report-job.mjs", "mcp.mjs", "page-rules.mjs", "plan-job.mjs", "tube-more.mjs", "local-more.mjs", "shop-more.mjs", "social-job.mjs", "everywhere-job.mjs", "search-more.mjs", "image-label.mjs", "watch.mjs", "page-evidence.mjs", "all-numbers.mjs", /* RR-474c */ "github-token.mjs", /* RR-474b */ "ai-key.mjs", /* RR-474 */ "articles-app.mjs", "blog-post.mjs", "blog-writer.mjs", "product-claims.mjs", /* RR-429 */ "links-autopilot.mjs", "links-job.mjs", /* RR-409 */ "store-package.mjs", /* RR-389 */ "demand-plan.mjs", "setup-guide.mjs", /* RR-388 C */ "platform.mjs", "own-pages.mjs", "comparison-guard.mjs", "owner-research.mjs", /* RR-387 */ "answer-fit.mjs", "issues.mjs", /* RR-404 */ "preview-stand-in.mjs", /* RR-386 */ "autopilot.mjs", "go-live.mjs", "site-scan.mjs", "autopilot-sync.mjs", "autopilot-runner.mjs", /* RR-381 */ "seo-more.mjs", "seo-jobs-more.mjs", /* RR-379 */ "dfs-call.mjs", "aso.mjs", "local-seo.mjs", "tech-seo.mjs", "rank-track.mjs", "ai-visibility.mjs", "seo-jobs.mjs", /* RR-378 */ "page-law.mjs", "truth-pass.mjs", /* RR-377 */ "ai-search.mjs", "withdrawn.mjs", /* RR-376 */ "topic-plans.mjs", /* RR-375 */ "free-search.mjs", "freshness.mjs", "rank-chart.mjs", /* RR-374 */ "answer-finder.mjs", /* RR-372 */ "supervisor.mjs", "crash-record.mjs", "runtime-pin.mjs", /* RR-369 */ "search-store.mjs", /* RR-369b */ "read-failures.mjs", /* RR-370 */ "dfs-task.mjs", "fact-intent.mjs", /* RR-374 */ "empty-answers.mjs", "qa-judge.mjs", "source-links.mjs", "links-worker.mjs", "search-meaning.mjs", /* RR-366 */ "pages-off.mjs", "pages-worker.mjs", "council-truth.mjs", "answer-ladder.mjs", "truth-prices.mjs", /* RR-362 */ "truth-checks.mjs", "blocks.mjs", "subject-demand.mjs", "competitors.mjs", "page-types.mjs", "jobs.mjs", "next-step.mjs", "notify.mjs", "watchdog.mjs", /* RR-360 */ "almiseo.mjs", /* RR-344 */ "article-dest.mjs", /* RR-318 */ "world.mjs", "web-text.mjs", "official.mjs", "page-count.mjs", /* RR-319 */ "lists.mjs", "page-plan.mjs", /* RR-320 */ "universities.mjs", "research5.mjs", /* RR-321 */ "recognition.mjs", "plan-list.mjs", "venues.mjs", "rates.mjs", "questions.mjs", "regulator-read.mjs", /* RR-322 */ "pseo.mjs", "browser-list.mjs", "indexing.mjs", /* RR-323 */ "demand.mjs", "subject-facts.mjs", "samples.mjs", /* RR-324 */ "keyword-db.mjs", "google-ads.mjs", "dataforseo.mjs", "search-power.mjs", "web-ai.mjs", "setup.mjs", "licence.mjs", "updater.mjs", "products.mjs", "theme.mjs", "ui.html", "secrets.mjs", "youtube-app.mjs", /* RR-348 b */ "social-app.mjs", "open-browser.mjs", "youtube-advice.mjs", "site-read.mjs", "product-check.mjs", "google-connect.mjs", "seo-pages.mjs", "features.mjs", /* RR-308 */ "youtube-niche.mjs", "youtube-plan.mjs", "describe.mjs", "publish.mjs", /* RR-310 */ "action-plan.mjs", "submit.mjs", "ai-write.mjs", /* RR-311 */ "youtube-signin.mjs", "youtube-insights.mjs", "ai-coach.mjs", /* RR-315 */ "guides.mjs", /* RR-326 */ "ads-wire.mjs", "keyword-service.mjs", /* RR-326 I */ "kp-file.mjs", /* RR-327 */ "local-pages.mjs", /* RR-328 */ "country-facts.mjs", "fee.mjs", "user-agent.mjs", /* RR-351 */ "facts-file.mjs", /* RR-353 */ "bing-webmaster.mjs", "social-links.mjs", /* RR-354 */ "exam-plan.mjs", "plain-words.mjs", /* RR-355 */ "page-quality.mjs", /* RR-356 */ "research.mjs", "improve.mjs", "recipe.mjs", /* RR-359 */ "coverage.mjs", "serp.mjs"]) copyFileSync(join(REPO, "desktop", f), join(stage, "desktop", f));
/* RR-307: the full site reader shares the public free test's own safety code (public addresses only, robots obeyed) — never a copy of it */
mkdirSync(join(stage, "site"), { recursive: true });
for (const f of [/* RR-348 b: the same caption checks as the website */ "title-check.mjs", "meaning.mjs", "cf-ai.mjs", "free-test.mjs", "leads.mjs", /* RR-326: the keyword service's countries */ "kw-seeds.mjs", /* RR-329: the queue and Google's country ids it reads */ "queue.mjs", "google-countries.json", /* RR-399 A7: the page builder's AlmiWorld family bar and footer, and the two files it reads at load */ "family.mjs", "family.generated.json", "almiworld-family.json"]) copyFileSync(join(REPO, "site", f), join(stage, "site", f));
/* RR-319 B1: AlmiWorld's own lists (AlmiStudy universities, AlmiSalary job roles, AlmiStudy subjects) — read-only copies, offered to AlmiWorld products */
cpSync(join(REPO, "desktop", "lists"), join(stage, "desktop", "lists"), { recursive: true });
mkdirSync(join(stage, "desktop", "brand"), { recursive: true });
copyFileSync(join(REPO, "desktop", "brand", "almiworld-logo.png"), join(stage, "desktop", "brand", "almiworld-logo.png"));
for (const f of ["licence-public.pem", "update-public.pem"]) copyFileSync(join(KEYS, f), join(stage, "desktop", "keys", f));
writeFileSync(join(stage, "package.json"), JSON.stringify({ name: "almivisibility-app", private: true, type: "module", version: VERSION }, null, 1));
writeFileSync(join(stage, "version.txt"), VERSION);
const ps = (cmd) => execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", cmd], { stdio: "pipe" });
/* 🔴 RR-363 A3: the package carries the launcher (the same program, with an empty payload): an in-app update replaces the app folder only, so without this a client's launcher never changes */
{ const tmp = join(OUT, `launcher-${VERSION}`); rmSync(tmp, { recursive: true, force: true }); mkdirSync(join(tmp, "p"), { recursive: true }); writeFileSync(join(tmp, "p", "version.txt"), VERSION); writeFileSync(join(tmp, "v.txt"), VERSION);
  ps(`Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::CreateFromDirectory('${join(tmp, "p")}', '${join(tmp, "p.zip")}', [IO.Compression.CompressionLevel]::Fastest, $false)`);
  mkdirSync(join(stage, "launcher"), { recursive: true }); compileSetup({ repo: REPO, out: join(stage, "launcher", "AlmiVisibility.exe"), payloadZip: join(tmp, "p.zip"), versionFile: join(tmp, "v.txt") }); rmSync(tmp, { recursive: true, force: true }); }
ps(`Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::CreateFromDirectory('${stage}', '${packageZip}', [IO.Compression.CompressionLevel]::Optimal, $false)`);
/* RR-365b: and once more on what was really packed: the package is what the app will verify with */
if (!TEST_KEYS) { const fault = packageKeysFault(readFileSync(packageZip), packageZip); if (fault) { rmSync(packageZip, { force: true }); rmSync(stage, { recursive: true, force: true }); console.error(`REFUSED — ${fault}. The package was removed.`); process.exit(4); } }
writeFileSync(join(OUT, `version-${VERSION}.txt`), VERSION);
compileSetup({ repo: REPO, out: setupExe, payloadZip: packageZip, versionFile: join(OUT, `version-${VERSION}.txt`) }); /* RR-305: the one compile step, shared with the installer test */
rmSync(stage, { recursive: true, force: true });
/* RR-342: signed when the owner's keys folder holds signing.json (desktop/sign.mjs) — no secret in it; without it, unsigned as before */
const signing = readSigning(KEYS), signed = signing?.ok ? signFile({ cfg: signing.cfg, file: setupExe }) : null;
console.log(`built ${setupExe} (${Math.round(statSync(setupExe).size / 1048576)} MB) · update package ${packageZip} · ${signed ? signed.line : signing ? `NOT signed — ${signing.why}` : "UNSIGNED (no signing.json in the keys folder)"}`);
if (signing && !signed?.ok) process.exit(3); // a signer was asked for: an unsigned Setup is not handed on as if it were signed
