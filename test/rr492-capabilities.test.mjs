/* RR-492 · ONE GATE PER BUILT MUST ITEM (the site-check items are in rr492-site-health.test.mjs). Everything outside is a stand-in: no search is
 * bought, no AI is asked, no page leaves this computer. Each gate was seen RED: helpers/rr492-faults.mjs breaks the code and expects the named test to fail. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { generateKeyPairSync } from "node:crypto";
import { tmpdir } from "node:os";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seoJobs } from "../desktop/seo-jobs.mjs";
import { pageScore, briefOf } from "../desktop/page-score.mjs";
import { intentOf, difficultyOf, DIFFICULTY_HELP, keywordRows, csvOf } from "../desktop/keyword-insight.mjs";
import { mentionRates, shareOfVoice } from "../desktop/ai-visibility.mjs";
import { aiOverviewFor, serpTask } from "../desktop/rank-track.mjs";
import { listingScore } from "../desktop/aso.mjs";
import { publishDraft, testSiteConnection } from "../desktop/publish.mjs";
import { ownShare, OWN_MIN, factReport } from "../desktop/page-evidence.mjs";
import { numbersOf } from "../desktop/all-numbers.mjs";
import { searchesDue } from "../desktop/search-power.mjs";
import { socialPlan } from "../desktop/social-app.mjs";
import { hreflangFaults, pageFacts } from "../desktop/site-health.mjs";
import { alternatesFor } from "../src/page/languages.mjs";
import { HERO, PLANS_BAND, DAYS, YT, SOCIAL } from "../site/home-sales.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), ".."), DAY = Date.parse("2026-12-20T10:00:00Z");
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
/* the jobs on kept files in memory; `answer(url, init)` is the whole outside world; `seen` is every address asked */
function jobs({ answer = () => new Response("no", { status: 404 }), files = {}, dfs = false, keys = {}, ai = false } = {}) {
  const seen = [], ledger = {}, box = { now: DAY };
  const j = seoJobs({ pread: (id, n, d) => (files[n] === undefined ? d : structuredClone(files[n])), pwrite: (id, n, v) => { files[n] = structuredClone(v); }, productOf: () => ({ name: "Fixture Coach", site: "https://fixture.example", subject: "speaking exam" }), sitePages: () => [], gscSite: () => null, phrases: () => [], asked: () => [],
    keys: { get: (n) => keys[n] ?? null, saved: (n) => Boolean(keys[n]) }, ai: { key: () => (ai ? "fixture-key" : null), allowed: () => true, add() {} }, askJson: async () => ({ ok: false, why: "no AI in this test" }),
    dfs: { ledger: () => ledger, save() {}, settings: () => ({ on: dfs, capDay: 5, capMonth: 30 }), creds: { login: () => (dfs ? "fixture" : null), password: () => (dfs ? "fixture" : null) } },
    engines: { read: () => ({}), write() {}, cap: () => 5 }, google: null, now: () => box.now, pace: async () => {}, pageMs: 0,
    fetchImpl: async (u, i = {}) => { seen.push({ url: String(u), body: i.body ? JSON.parse(i.body) : null }); return answer(String(u), i); } });
  return { j, files, seen, box };
}
const PAGE = (t, body) => `<html><head><title>${t}</title><meta name="description" content="${t}, step by step, with a timer."></head><body><main><h1>${t}</h1>${body}</main></body></html>`;
const ROBOTS = (u, closed = []) => (u.endsWith("/robots.txt") ? new Response(closed.some((h) => u.includes(h)) ? "User-agent: *\nDisallow: /" : "User-agent: *\nAllow: /", { status: 200, headers: { "content-type": "text/plain" } }) : null);

test("WEB-12 · one page is scored for one search, and scored higher after the fix", async () => {
  let html = PAGE("Welcome", "<p>We help people. Call us.</p>");
  const { j } = jobs({ answer: (u) => ROBOTS(u) ?? new Response(html, { status: 200, headers: { "content-type": "text/html" } }) });
  const a = await j.press("p", "onpage", "check", { keyword: "speaking test tips", page: "https://fixture.example/speaking-test-tips" }); assert.ok(a.ok, JSON.stringify(a)); const first = a.view.score;
  assert.ok(a.view.sections[0].lines.filter((l) => l.ok === false).every((l) => l.solution), "each failed line says what to change");
  html = PAGE("Speaking test tips: 5 that work", `<p>These speaking test tips help you answer calmly.</p><h2>Speaking tips for the day</h2><p>Read <a href="/a">a</a>, <a href="/b">b</a> and <a href="/c">c</a>. Source: <a href="https://official.example/">the test body</a>.</p><h2>What to practise</h2><p>Talk for two minutes.</p>`);
  const b = await j.press("p", "onpage", "check", { page: "https://fixture.example/speaking-test-tips" }); assert.ok(b.view.score > first + 30, `${first} → ${b.view.score}`); assert.match(b.line, new RegExp(`it was ${first}`));
  assert.match(b.view.sections[0].read, /own score/); assert.match(b.view.sections[0].read, /does not promise a position/);
});

test("CNT-01 + KW-04 · the brief is made from the pages that rank, names them, obeys robots.txt and says whether Google showed an AI Overview", async () => {
  const body = (x) => `<p>A model answer helps. The model answer shows timing. ${"Plan the role play before you speak. ".repeat(6)}</p><h2>How long is the role play?</h2><p>${x}</p>`;
  const serp = { status_code: 20000, tasks: [{ status_code: 20000, cost: 0.002, result: [{ items: [{ type: "ai_overview" }, ...["a", "b", "closed"].map((h, i) => ({ type: "organic", rank_group: i + 1, url: `https://${h}.example/p` }))] }] }] };
  const { j, seen } = jobs({ dfs: true, answer: (u) => ROBOTS(u, ["closed.example"]) ?? (u.includes("dataforseo") ? json(serp) : new Response(PAGE(u, body(u)), { status: 200, headers: { "content-type": "text/html" } })) });
  const r = await j.press("p", "onpage", "brief", { keyword: "speaking test", country: "gb" }); assert.ok(r.ok, JSON.stringify(r));
  const s = Object.fromEntries(r.view.sections.map((x) => [x.title, x])), top = s['Writing brief for "speaking test"']; assert.equal(top.table.rows.length, 2); assert.match(top.read, /AI Overview/); assert.ok(top.lines.some((l) => /closed\.example.*robots\.txt/.test(l.line)));
  assert.ok(!seen.some((x) => x.url === "https://closed.example/p"), "a page whose robots.txt says no was opened");
  assert.ok(s["Subjects they share"].table.rows.some((x) => /role play/.test(x[0]) && x[1] === 2 && /a\.example, b\.example/.test(x[2]))); assert.ok(s["Questions they answer"].table.rows.some((x) => /How long/.test(x[0])));
});

test("CNT-02 · the same draft scores higher once the missing subjects are in it, and lower when words are stuffed", () => {
  const topics = ["role play", "model answer", "timing"], base = "# Speaking test tips\nSpeaking test tips for your exam day.\n## Speaking plan\nTalk calmly every day.\n## More\nGood luck.";
  const a = pageScore({ keyword: "speaking test tips", draft: base, isDraft: true, topics }), b = pageScore({ keyword: "speaking test tips", draft: `${base}\nDo a role play. Read a model answer. Watch your timing.`, isDraft: true, topics }), c = pageScore({ keyword: "speaking test tips", draft: `${base}\n${"speaking ".repeat(140)}`, isDraft: true, topics });
  assert.deepEqual(a.missing, topics); assert.deepEqual(b.missing, []); assert.ok(b.score > a.score); assert.ok(c.score < a.score, "stuffing must not pay");
});

test("KW-02 · difficulty is 0 to 100, moves with volume and competition, is blank without a figure, and the screen says how it is made", () => {
  const easy = difficultyOf({ text: "how to write an oet referral letter for nurses", monthly: 40 }), hard = difficultyOf({ text: "car insurance", monthly: 500000, competition: "HIGH" });
  for (const n of [easy, hard]) assert.ok(n >= 0 && n <= 100); assert.ok(hard > easy + 40, `${easy} ${hard}`); assert.equal(difficultyOf({ text: "x y", monthly: null }), null); assert.match(DIFFICULTY_HELP, /own estimate, not a measurement/);
});

test("KW-03 · the purpose of a search is named right for a list of known searches", () => {
  for (const [t, w] of [["buy running shoes", "transactional"], ["best running shoes", "commercial"], ["nike vs adidas", "commercial"], ["how to tie shoes", "informational"], ["what is the best shoe for running", "commercial"], ["gmail login", "navigational"], ["oet fee", "commercial"], ["ielts writing task 2 sample", "informational"], ["where can i buy tickets", "transactional"], ["fixture coach", "navigational"]]) assert.equal(intentOf(t, { brands: ["Fixture Coach"] }), w, t);
});

test("KW-01 + REP-02 · the keyword list is filtered by purpose, question and place; a CSV holds every row and no cell runs as a formula", () => {
  const db = { keywords: Object.fromEntries([["buy oet course", 90, "Pakistan"], ["what is oet", 900, "Pakistan"], ["oet test", 5000, "India"]].map(([text, said, location]) => [text, { text, now: { a: { said, label: null, location, period: "2025-10..2026-09", source: "Keyword Planner", on: "2026-10-31" } } }])) }, currentOf = (k) => Object.values(k.now)[0] ?? null;
  assert.deepEqual(keywordRows(db, { currentOf, filter: { intent: "transactional" } }).map((r) => r.text), ["buy oet course"]); assert.deepEqual(keywordRows(db, { currentOf, filter: { questions: true } }).map((r) => r.text), ["what is oet"]); assert.equal(keywordRows(db, { currentOf, filter: { location: "Pakistan" } }).length, 2);
  const csv = csvOf(["a", "b"], [["=1+1", "x, y"], ["-5", "ok"]]); assert.equal(csv.split("\r\n").length, 4); assert.ok(csv.includes(`'=1+1,"x, y"`) && csv.includes("-5,ok"));
  const ui = readFileSync(join(REPO, "desktop", "ui.html"), "utf8"), fn = /function tableCsv\(t\) \{[^\n]*\}/.exec(ui)?.[0], cell = /const csvCell = [^\n]*/.exec(ui)?.[0]; assert.ok(fn && cell, "every table gets the button");
  const made = new Function(`${cell}\n${fn}\nreturn tableCsv;`)()({ rows: [["Word", "Place"], ["=HYPERLINK(1)", "Leeds, UK"], ["oet", "12"]].map((r) => ({ cells: r.map((textContent) => ({ textContent })) })) }); assert.equal(made, `\ufeffWord,Place\r\n'=HYPERLINK(1),"Leeds, UK"\r\noet,12\r\n`);
  assert.match(ui, /new MutationObserver\(\(\) => csvButtons\(\)\)/, "tables drawn later get it too");
});

test("AEO-01…04 · each question is asked several times; the screen shows a share of N runs, never a rank, with each assistant's share of voice and the whole answer", async () => {
  let n = 0; const long = "Fixture Coach is one option. ".repeat(40);
  const { j, files } = jobs({ keys: { PERPLEXITY_API_KEY: "fixture" }, answer: (u) => { if (!u.includes("perplexity")) return new Response("no", { status: 404 }); n++; return json({ choices: [{ message: { content: n % 2 ? long : "Rival Prep is good." } }], citations: n % 2 ? ["https://fixture.example/a"] : ["https://rival.example/"], usage: { prompt_tokens: 10, completion_tokens: 10 } }); } });
  const r = await j.press("p", "aiv", "run", { brand: "Fixture Coach", domain: "fixture.example", questions: "Which app helps with speaking?", competitors: "Rival Prep", engines: "perplexity", repeats: "4" }); assert.ok(r.ok, JSON.stringify(r)); assert.equal(n, 4);
  assert.match(r.line, /Mentioned in 50% of 4 runs, cited in 50%/); const t = r.view.sections.map((s) => s.title); assert.equal(t[0], "Mentioned in 50% of 4 runs"); assert.ok(r.view.sections[0].read.includes("Fewer than 10 runs"));
  const share = r.view.sections.find((s) => /share next to/.test(s.title)); assert.deepEqual(share.table.rows[0].slice(1), [4, "50%", "50%"]);
  const full = r.view.sections.find((s) => /word for word/.test(s.title)); assert.ok(full.table.rows.some((x) => x[3].length > 1000), "the answer was cut short");
  assert.doesNotMatch(JSON.stringify(r.view.sections), /rank #|score of 100|of 100/i); assert.equal(files["seo-aiv.json"].runs.length, 1);
  assert.deepEqual(mentionRates([{ fail: "x" }]).all, { runs: 0, named: null, cited: null, notRead: 1 }, "a failed answer is never counted as a no"); assert.equal(shareOfVoice([], { brand: "B" }).engines.length, 0);
});

test("WEB-09 + INT-03 · when Google refuses the speed test the screen says NOT measured, and no score is shown", async () => {
  const { j } = jobs({ answer: (u) => (u.includes("pagespeedonline") ? json({ error: { code: 429, message: "Quota exceeded for quota metric" } }, 429) : new Response(PAGE("Home", "<p>x</p>"), { status: 200, headers: { "content-type": "text/html" } })) });
  const r = await j.press("p", "tech", "run", { max: "1" }); assert.match(r.line, /Speed was not measured on 1/); assert.equal(r.view.score ?? null, null); assert.ok(JSON.stringify(r.view).includes("Speed was NOT measured on 1 of 1 pages")); assert.ok(!/score 100/.test(j.kinds("p")[0]));
});

test("RNK-01 + RNK-02 · a phone search is its own search, and the AI Overview is said with or without you", () => {
  assert.equal(serpTask("a", "gb").device, undefined); assert.deepEqual([serpTask("a", "gb", "en", "mobile").device, serpTask("a", "gb", "en", "mobile").os], ["mobile", "android"]);
  const res = (url) => [{ items: [{ type: "ai_overview", items: [{ references: [{ url }] }] }, { type: "organic", url: "https://fixture.example/" }] }];
  assert.equal(aiOverviewFor([{ items: [] }], "fixture.example"), "no"); assert.equal(aiOverviewFor(res("https://rival.example/"), "fixture.example"), "yes, without you"); assert.equal(aiOverviewFor(res("https://www.fixture.example/p"), "fixture.example"), "yes, and it cites you");
});

test("ASO-01…03 · a word repeated from the title is flagged; Apple's free ranks are kept once a day, by themselves, with nothing bought", async () => {
  const L = { store: "apple", title: "Fixture: Learn Speaking", short: "Exam practice", keywordsField: "learn,speaking,nurse", description: "x", screenshots: [] }, line = (x) => listingScore(x).lines.find((l) => /keyword field repeats/.test(l.line));
  assert.match(line(L).line, /2 words.*learn, speaking/); assert.equal(line({ ...L, keywordsField: "nurse" }).ok, true);
  const files = { "seo-aso.json": { current: "apple:1", apps: { "apple:1": { id: "1", store: "apple", country: "us", listing: L, keywords: ["speaking practice"] } } } };
  const { j, seen, box } = jobs({ dfs: true, files, answer: (u) => (u.includes("itunes.apple.com") ? json({ results: [{ trackId: 9, trackName: "Rival" }, { trackId: 1, trackName: "Fixture" }] }) : json({}, 404)) });
  await j.due("p"); await j.due("p"); const asked = seen.filter((x) => x.url.includes("itunes")).length; assert.ok(asked >= 1); box.now += 864e5; await j.due("p"); assert.equal(seen.filter((x) => x.url.includes("itunes")).length, asked * 2, "once a day");
  assert.ok(!seen.some((x) => x.url.includes("dataforseo")), "the daily round bought something"); assert.deepEqual(files["seo-aso.json"].apps["apple:1"].history.points.map((p) => p.rank), [2, 2]);
});

const WP = { kind: "wordpress", site: "https://blog.example", user: "owner" }, DRAFT = { readyAsDraft: true, url: "https://blog.example/a", title: "A", html: PAGE("A", "<p>Text</p>") };
test("CNT-04 · a WordPress page goes as a draft when the client chose drafts, live when they chose live, and an old connection is not changed", async () => {
  const sent = []; const go = async (sendAs) => publishDraft({ draft: DRAFT, target: { ...WP, ...(sendAs ? { sendAs } : {}) }, key: "k", fetchImpl: async (u, i) => { const b = i.body ? JSON.parse(i.body) : null; if (b) sent.push(b.status); return json(i.method === "POST" ? { id: 5, link: "https://blog.example/a/" } : []); } });
  const d = await go("draft"); assert.equal(sent.at(-1), "draft"); assert.equal(d.live, null); assert.match(d.preview.line, /It is not live/); const l = await go("live"); assert.equal(sent.at(-1), "publish"); assert.equal(l.live, "https://blog.example/a/"); await go(null); assert.equal(sent.at(-1), "publish");
  assert.match(readFileSync(join(REPO, "desktop", "main.mjs"), "utf8"), /sendAs: v\.sendAs === "live" \? "live" : "draft"/, "a new connection sends drafts unless live is chosen"); assert.match(readFileSync(join(REPO, "desktop", "main.mjs"), "utf8"), /preview\?\.draft \? `\$\{written\} of \$\{N\} sent to \$\{preview\.repo\} as drafts/, "many drafts at once are said as drafts, never as a branch");
});

test("INT-02 · the WordPress test reads only, and says why a key is refused or may not write", async () => {
  const ask = (status, body) => { const m = []; return testSiteConnection({ target: { ...WP, sendAs: "draft" }, key: "k", fetchImpl: async (u, i) => { m.push(i.method); return json(body, status); } }).then((r) => ({ ...r, m })); };
  const ok = await ask(200, { name: "Owner", capabilities: { edit_pages: true, edit_posts: true } }); assert.equal(ok.ok, true); assert.deepEqual(ok.m, ["GET"]); assert.match((await ask(401, { message: "no" })).line, /refused the user name or the application password/); assert.equal((await ask(200, { name: "Reader", capabilities: {} })).ok, false);
});

test("INT-01 + RNK-05 · Search Console's searches are read again after a week, and only when connected", () => {
  const sc = (d) => ({ kind: "CONNECTED", site: "sc-domain:fixture.example", on: d }); assert.equal(searchesDue(sc("2026-11-07"), DAY), true); assert.equal(searchesDue(sc("2026-12-18"), DAY), false); assert.equal(searchesDue({ ...sc("2026-11-07"), kind: "FILE" }, DAY), false); assert.equal(searchesDue(null, DAY), false);
  assert.match(readFileSync(join(REPO, "desktop", "main.mjs"), "utf8"), /searchesDue\(sc, Date\.now\(\)\)/);
});

const WORDS = (seed, n) => Array.from({ length: n }, (_, i) => `${seed}${(i * 7) % 97}x${i}`).join(" ");
test("PSEO-02 + GRD-04 · of pages that differ only by a name the first stays and the copies wait; a page already on the site is never held", () => {
  const same = WORDS("w", 200), page = (n, own = "") => ({ url: `https://x.example/${n}`, html: PAGE(`Exam for ${n}`, `<p>${same} ${n} ${own}</p>`) }), set = [page("dentists"), page("vets"), page("nurses", WORDS("n", 120))];
  const r = ownShare(set); assert.deepEqual(r.map((x) => x.ok), [true, false, true]); assert.equal(r[1].like, set[0].url); assert.ok(r[1].percent < OWN_MIN * 100);
  assert.deepEqual(ownShare(set, { onSite: (u) => u.endsWith("vets") }).map((x) => x.ok), [false, true, true]); assert.deepEqual(ownShare(set, { onSite: () => true }).map((x) => x.ok), [true, true, true], "two copies already on the site both stay");
  const main = readFileSync(join(REPO, "desktop", "main.mjs"), "utf8"); assert.match(main, /if \(isCopy\(d\) && !pread\(id, "published\.json"/); assert.match(main, /!\(isCopy\(x\) && !records\.some/);
});

test("PSEO-03 · the language links the app writes pass its own check: return links, self link, x-default", () => {
  const url = { en: "https://x.example/a", es: "https://x.example/es/a", ar: "https://x.example/ar/a" }, langs = Object.keys(url), facts = langs.map((l) => pageFacts({ url: url[l], html: `<html lang="${l}"><head><title>${l}</title>${alternatesFor(langs, (x) => url[x])}</head><body>x</body></html>` }));
  assert.deepEqual(hreflangFaults(facts), []); assert.ok(hreflangFaults([facts[0], { ...facts[1], alternates: [] }, facts[2]]).length > 0, "the check sees a missing return link");
});

test("CNT-06 · every sentence with a figure is listed with its source, and one without a source is marked", () => {
  const r = factReport(PAGE("Fees", `<h2>Cost</h2><p>The test costs $587 in 2026. <a href="https://official.example/fees">Official fees</a></p><h2>Pass</h2><p>You need 350 of 500 points to pass.</p><p>9 questions answered below, each with its source.</p>`), { site: "https://x.example" });
  assert.deepEqual([r.facts, r.sourced, r.missing], [2, 1, 1]); assert.match(r.rows.find((x) => !x.source).sentence, /350 of 500/); assert.equal(r.line, "1 of 2 sentences with a figure have a source.");
});

test("SOC-02 · a caption has nothing left to fill in and no hashtag that names no subject", () => {
  for (const platform of ["tiktok", "instagram"]) { const p = socialPlan({ platform, niche: "OET exam practice" }), all = [...p.hooks.map((h) => h.hook), p.caption, ...p.hashtagSets.map((s) => s.line)].join("\n"); assert.doesNotMatch(all, /\[|#practice\b|hacks/i, all); assert.ok(p.hashtagSets.length >= 1); }
});

test("ECO-04 · product text written by AI carries Google's own label, ready to copy", () => {
  const { j } = jobs({ files: { "seo-shop.json": { write: { on: "2026-12-20", title: "Mug <A>", bullets: [], description: "Blue & white", tags: [], faults: [] }, listing: { title: "Mug", from: { name: "x" }, on: "2026-12-20" }, listingLines: [] } } });
  const s = j.view("p", "shop").sections.find((x) => /better listing/i.test(x.title)); assert.match(s.read, /AI-written/); const t = s.ready.map((r) => r.text).join("\n"); assert.match(t, /<g:structured_title><g:digital_source_type>trained_algorithmic_media<\/g:digital_source_type><g:content>Mug &lt;A&gt;/); assert.match(t, /structured_description/);
});

test("REP-01 + REP-03 · one table holds every module; each number has its kind, source and date; a module never run is never a zero", () => {
  const files = { "check.json": { score: 71, on: "2026-12-19T01:00:00Z" }, "search-console.json": { on: "2026-12-18", window: "a to b", queries: [{ clicks: 3, impressions: 40 }] }, "seo-tech.json": { on: "2026-12-18", speed: [] }, "seo-aiv.json": { runs: [{ on: "2026-12-18", rows: [{ question: "q", engine: "claude", mentioned: true }, { question: "q", engine: "claude" }] }] } };
  const rows = numbersOf({ read: (n, d) => files[n] ?? d }), by = (w) => rows.find((r) => r.what.startsWith(w)); assert.ok(rows.length >= 12);
  for (const r of rows) assert.ok(r.number === "not run yet" || (r.kind.length > 3 && r.source.length > 3 && /^\d{4}-\d\d-\d\d$/.test(r.on)), JSON.stringify(r));
  assert.equal(by("Website score").number, "71"); assert.equal(by("AI assistants").number, "in 50% of 2 runs"); assert.match(by("Page speed").number, /not measured/); assert.equal(by("Sites that link").number, "not run yet");
});

test("IN THE APP · the keyword rows and their CSV, the numbers table and the new job answer from the running app", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rr492-gate-")), kp = generateKeyPairSync("ed25519"), { makeOwnerLicence } = await import("../services/licence/service.mjs");
  writeFileSync(join(dir, "licence-public.pem"), kp.publicKey.export({ type: "spki", format: "pem" }));
  writeFileSync(join(dir, "config.json"), JSON.stringify({ testSecretsInMemory: true, testAllowLocalSites: true, testOffline: true, keysDir: dir, weeklyFirstMs: 2147483647, owner: makeOwnerLicence({ privateKeyPem: kp.privateKey.export({ type: "pkcs8", format: "pem" }), now: Date.now() }), licenceUrl: "http://127.0.0.1:9/", updateChannelUrl: "http://127.0.0.1:9/", keywordServiceUrl: "http://127.0.0.1:9/" }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/_API_KEY$|_TOKEN$|APP_PASSWORD|DATAFORSEO/.test(k))), p = spawn(process.execPath, [join(REPO, "desktop", "main.mjs"), `--data=${dir}`], { stdio: "ignore", env, windowsHide: true });
  const srv = createServer((q, r) => { r.writeHead(200, { "content-type": "text/html" }); r.end(PAGE("Fixture", "<p>x</p>")); }); await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  try {
    for (let i = 0; i < 300 && !existsSync(join(dir, "run.json")); i++) await new Promise((r) => setTimeout(r, 100));
    const url = `http://127.0.0.1:${JSON.parse(readFileSync(join(dir, "run.json"), "utf8")).port}/api/products`, get = (x) => fetch(url + x).then(async (r) => ({ http: r.status, ...(await r.json()) }));
    const made = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Fixture Coach", site: `http://127.0.0.1:${srv.address().port}`, goal: { grow: "website", hasWebsite: true } }) }).then((r) => r.json()), id = made.product?.id; assert.ok(id, JSON.stringify(made));
    const row = (text, said) => [text, { text, firstSeen: "2026-10-31", lastSeen: "2026-10-31", files: [], now: { "All locations": { said, label: null, location: "All locations", period: "2025-10-01..2026-09-30", source: "Keyword Planner", on: "2026-10-31" } } }]; mkdirSync(join(dir, "products", id), { recursive: true }); writeFileSync(join(dir, "products", id, "keyword-db.json"), JSON.stringify({ v: 1, files: {}, keywords: Object.fromEntries([row("buy fixture coach course", 90), row("what is fixture coach", 900)]) }));
    const rows = await get(`/${id}/keywords/rows?purpose=transactional`); assert.equal(rows.http, 200, JSON.stringify(rows)); assert.deepEqual(rows.rows.map((r) => [r.text, r.purpose]), [["buy fixture coach course", "transactional"]]); assert.ok(rows.rows[0].difficulty > 0 && rows.rows[0].source && rows.rows[0].on);
    const c = await get(`/${id}/keywords/csv`); assert.equal(c.http, 200); assert.equal(c.csv.trim().split("\r\n").length, 3); assert.ok((await get(`/${id}/numbers`)).rows.length >= 12); assert.equal((await get(`/${id}/job/onpage`)).job, "onpage");
  } finally { p.kill(); srv.close(); srv.closeAllConnections(); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("CLAIMS · the website promises no rank, no daily page, no automatic posting", () => {
  const pages = readFileSync(join(REPO, "site", "pages.mjs"), "utf8"), all = [HERO.sub, PLANS_BAND.heading, PLANS_BAND.sub, DAYS.heading, YT.sub, SOCIAL.sub, /pricingHeading: "([^"]+)"/.exec(pages)[1]].join(" ");
  assert.doesNotMatch(all, /guarantee|#1|rank higher|while you sleep|every (single )?day|pushes your content|get found/i);
});
