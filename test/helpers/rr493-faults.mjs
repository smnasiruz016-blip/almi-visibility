/**
 * RR-493 · EVERY NEW PART MUST BE MISSED WHEN IT IS GONE. Each function this round added is knocked out, one at a time (it answers nothing), and the
 * named faults below break one rule each; the tests of that module must turn RED every time, and be GREEN untouched. It works on copies in a
 * temporary folder: the repository's own files are never changed.
 *
 *   node test/helpers/rr493-faults.mjs --deliberate [--only=part of a name] [--at=copies]
 */
import "./harness-gate.mjs"; // first: exits 2 unless run deliberately
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", ".."), opt = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const TESTS = readdirSync(join(REPO, "test")).filter((f) => /^rr493-.*\.test\.mjs$/.test(f)), text = (f) => readFileSync(join(REPO, f), "utf8").replaceAll("\r\n", "\n");
/* the modules made this round, and single functions added to older ones */
const NEW = ["ai-bridge", "ai-watch-job", "article-extras", "aso-watch", "image-label", "keyword-job", "language-pages", "links-more", "live-open", "local-more", "mcp", "page-rules", "plan-job", "report-job", "search-more", "shop-more", "site-tools", "social-job", "tube-job", "tube-more", "watch"];
const ADDED = { "ai-visibility": ["engineAdvice", "pickModel", "throughAnswer", "mentionRates", "shareOfVoice"], "rank-track": ["shareOfResults", "rankDrops", "aiOverviewFor"], aso: ["storeIdeas"], serp: ["realHost"], "seo-jobs": ["jobPrices"], "page-evidence": ["nearCopies"], "site-health": ["accessFaults"], "browser-list": ["withoutGooglePages"] };
/* a job's tests reach these modules through another one */
const ALSO = { "onpage-job": ["rr493-paid-jobs.test.mjs"], aso: ["rr493-paid-jobs.test.mjs"], "keyword-job": ["rr493-paid-jobs.test.mjs", "rr493-screens.test.mjs"], "rank-track": ["rr493-paid-jobs.test.mjs"], serp: ["rr493-paid-jobs.test.mjs"], "seo-jobs": ["rr493-paid-jobs.test.mjs"], watch: ["rr493-links-more.test.mjs"] };
/* one rule broken each: [name, file, from, to] */
const NAMED = [
  ["a refused scheduled article is not said", "articles-app", "if (!sent.ok) d.didIt", "if (false) d.didIt"],
  ["the markup never reaches WordPress", "publish", "content = markup ? `${body}\\n${markup}` : body", "content = body"],
  ["stripped markup stays as text on the page", "publish", "if (markup && typeof kept === \"string\"", "if (false && typeof kept === \"string\""],
  ["a description is cut at its apostrophe", "seo-jobs", "content=([\"'])([\\s\\S]*?)\\1", "content=([\"'])([^\"']*)"],
  ["another site's addresses become the client's own pages", "site-tools", "if (given.length && !typed.length) return", "if (false) return"],
  ["two products share one title", "site-tools", "!rows.some((y) => y[k].toLowerCase() === t.toLowerCase())", "true"],
  ["a free button buys a check", "seo-jobs", "if (input.suggest && !(gsc && d.google)) return", "if (false) return"],
  ["Google's hidden addresses are opened", "onpage-job", "urls = urls.filter((u) => !GOOGLE_OWN.test(u));", ""],
  ["one star is not a problem", "aso", "r.stars && r.stars <= 2 ? \"bugs\" : \"other\"", "\"other\""],
  ["a reply names a page nobody gave", "aso", "Never name a page, an address, a phone number or a person that was not given to you.", "Say: through the support page."],
  ["rule 2: a number no source holds", "page-rules", "if (odd.length) say(2", "if (false) say(2"],
  ["rule 3: facts of its own", "page-rules", "if (own < R3.ownFacts)", "if (false)"],
  ["rule 5: a word target in the writer", "plan-job", "no length to fill", "write at least 1200 words"],
  ["rule 6: no author", "page-rules", "author !== undefined && !clean(author)", "false"],
  ["rule 8: a third shared", "page-rules", "if (s > PAGE_RULES.copy)", "if (s > 2)"],
  ["rule 9: a page that does not open", "page-rules", "if (opens && ", "if (false && "],
  ["rule 9: a paid link unmarked", "page-rules", "if (/\\bdata-paid\\b/", "if (false && /\\bdata-paid\\b/"],
  ["rule 10: the phrase over and over", "page-rules", "if (n >= PAGE_RULES.uses", "if (false && n >= PAGE_RULES.uses"],
  ["rule 11: markup the reader cannot see", "page-rules", "if (hidden) {", "if (false) {"],
  ["rule 12: no mark on product text", "site-tools", "trained_algorithmic_media:", ""],
  ["rule 14: a promise passes", "page-rules", "if (PROMISE.test(", "if (false && PROMISE.test("],
  ["rule 15: advice to everyone", "ai-visibility", "a.engines.filter((e) => miss.has(e))", "a.engines"],
  ["money: the cap is not asked", "dfs-call", "if (day + worst > capDay + 1e-9)", "if (false)"],
  ["money: a kept answer is bought again", "dfs-call", "if (k) return { ok: true, result: k.result, cost: 0, fromKept: true };\n      const g = gate(worst); if (!g.ok) return { ok: false, why: g.why, off: g.off === true };\n      const t = await promise", "const g = gate(worst); if (!g.ok) return { ok: false, why: g.why, off: g.off === true };\n      const t = await promise"],
  ["money: 'no results' is a failure", "dfs-call", "if (t.status_code === 40102)", "if (false)"],
  ["Google pages: let in by any value", "browser-list", "allowed === true ?", "allowed ?"],
  ["Google pages: on without the warning", "main", "if (v.on === true && v.read !== true) return", "if (false) return"],
  ["groups: two shared pages are enough", "keyword-job", "SHARED_PAGES = 3", "SHARED_PAGES = 2"],
  ["drops: four places are a fall", "rank-track", "rankDrops(h, by = 5)", "rankDrops(h, by = 4)"],
];
/** the place right after a function's own opening: where `return;` makes it answer nothing */
function bodyAt(src, from) { let i = src.indexOf("(", from), n = 0, q = null; for (; i < src.length; i++) { const c = src[i]; if (q) { if (c === "\\") i++; else if (c === q) q = null; continue; } if (c === '"' || c === "'" || c === "`") q = c; else if (c === "(") n++; else if (c === ")" && --n === 0) break; } return i + 1; }
function knock(src, name) {
  const fn = new RegExp(`^(?:export |  )?(?:async )?function ${name}\\(`, "m").exec(src); if (fn) { const b = src.indexOf("{", bodyAt(src, fn.index)); return `${src.slice(0, b + 1)} return undefined; ${src.slice(b + 1)}`; }
  const c = new RegExp(`^(?:export |  )const ${name} = (?:async )?(?=\\(|[a-z]+ =>)`, "m").exec(src); if (!c) return null; const at = src.indexOf("=>", src[c.index + c[0].length] === "(" ? bodyAt(src, c.index + c[0].length) : c.index) + 2, rest = src.slice(at).trimStart(); return rest[0] === "{" ? `${src.slice(0, at)} { return undefined; ${rest.slice(1)}` : `${src.slice(0, at)} true ? undefined : ${rest}`;
}
const namesIn = (src) => [...src.matchAll(/^(?:export |  )(?:async )?function (\w+)\(|^export const (\w+) = (?:async )?(?:\(|[a-z]+ =>)/gm)].map((m) => m[1] ?? m[2]);
const testsOf = (m) => [...new Set([...TESTS.filter((t) => text(`test/${t}`).includes(`desktop/${m}.mjs`) || (m === "main" && /main\.mjs/.test(text(`test/${t}`)))), ...(ALSO[m] ?? []), ...(m === "dfs-call" ? ["rr493-paid-jobs.test.mjs"] : [])])];
const jobs = [
  ...[...NEW.map((m) => [m, null]), ...Object.entries(ADDED)].flatMap(([m, only]) => { const src = text(`desktop/${m}.mjs`); return (only ?? namesIn(src)).map((n) => ({ name: `${m} · ${n}`, m, code: knock(src, n) })); }),
  ...NAMED.map(([name, m, a, b]) => { const src = text(`desktop/${m}.mjs`); return { name, m, code: src.split(a).length === 2 ? src.replace(a, () => b) : null, why: `${src.split(a).length - 1} places` }; }),
].filter((j) => !opt("only") || j.name.includes(opt("only")));
const lost = jobs.filter((j) => j.code === null), todo = jobs.filter((j) => j.code !== null);
const run = (dir, files) => new Promise((done) => { let out = ""; const p = spawn(process.execPath, ["--test", "--test-concurrency=2", ...files.map((f) => `test/${f}`)], { cwd: dir, windowsHide: true }), t = setTimeout(() => p.kill(), 90000); for (const s of [p.stdout, p.stderr]) s.on("data", (c) => { out += c; }); p.on("close", (code) => { clearTimeout(t); done({ code, out, red: [...out.matchAll(/^\s*✖ (.+?) \(/gm)].map((m) => m[1]).filter((x) => !/^test/.test(x))[0] ?? (/SyntaxError/.test(out) ? "SYNTAX" : code === null ? "TIME" : null) }); }); });
const base = mkdtempSync(join(tmpdir(), "rr493-faults-")), copies = Array.from({ length: Number(opt("at")) || 5 }, (_, i) => join(base, String(i))), blind = [], odd = [];
try {
  for (const c of copies) { mkdirSync(join(c, "test"), { recursive: true }); for (const f of ["desktop", "src", "config", "site", "package.json"]) cpSync(join(REPO, f), join(c, f), { recursive: true }); for (const t of TESTS) cpSync(join(REPO, "test", t), join(c, "test", t)); }
  const clean = await run(copies[0], TESTS); if (clean.code !== 0) throw new Error(`not GREEN untouched: ${clean.red} ${clean.out.slice(0, 900)}`); console.log(`GREEN untouched: ${TESTS.length} test files. ${todo.length} faults, one at a time.`);
  let k = 0, red = 0; await Promise.all(copies.map(async (dir) => { while (k < todo.length) { const j = todo[k++], f = join(dir, "desktop", `${j.m}.mjs`), was = readFileSync(f), files = testsOf(j.m); writeFileSync(f, j.code); const r = files.length ? await run(dir, files) : { code: 0 }; writeFileSync(f, was); if (r.code === 0) blind.push(j.name); else if (r.red === "SYNTAX" || r.red === "TIME") odd.push(`${j.name} (${r.red})`); else red++; } }));
  console.log(`RED: ${red} of ${todo.length}.`); if (blind.length) console.log(`STAYED GREEN (no test sees it): ${blind.length}\n  ${blind.sort().join("\n  ")}`); if (odd.length) console.log(`NOT PROVED: ${odd.length}\n  ${odd.join("\n  ")}`); if (lost.length) console.log(`NOT FOUND: ${lost.map((j) => `${j.name}${j.why ? ` (${j.why})` : ""}`).join(", ")}`);
  process.exitCode = blind.length || odd.length || lost.length ? 1 : 0;
} finally { rmSync(base, { recursive: true, force: true }); }
