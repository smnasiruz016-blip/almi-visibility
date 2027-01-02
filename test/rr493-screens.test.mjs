/** RR-493 · the buttons of the new jobs, pressed on made-up data: what they keep, what they say, and what they refuse. No network, no key. */
import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { planJob } from "../desktop/plan-job.mjs";
import { asoWatch, reviewsUrl } from "../desktop/aso-watch.mjs";
import { localMore } from "../desktop/local-more.mjs";
import { siteToolsJob } from "../desktop/site-tools.mjs";
import { tubeJob, thumbHtml } from "../desktop/tube-job.mjs";
import { searchMore } from "../desktop/search-more.mjs";
import { readPage } from "../desktop/links-autopilot.mjs";
import { pageOf, seoJobs } from "../desktop/seo-jobs.mjs";
import { reportJob } from "../desktop/report-job.mjs";
import { drawPng } from "../desktop/article-extras.mjs";

const DAY = "2026-12-20", NOW = Date.parse(`${DAY}T12:00:00Z`), host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return null; } }, list = (t) => String(t ?? "").split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const box = (files = {}) => { const saved = {}; return { files, saved, load: (i, n) => structuredClone(files[n] ?? {}), keep: (i, n, x) => { files[n] = structuredClone(x); }, saveFile: (i, n, b) => { saved[n] = b; return `C:/x/${n}`; } }; };
const common = { today: () => DAY, now: () => NOW, pace: async () => {}, hostOf: host, listOf: list, moneyLine: () => "money", countryName: (c) => ({ us: "United States", gb: "United Kingdom" })[c] ?? null };
const ai = (ask) => () => ({ key: ask ? "k" : null, ask, allowed: () => true, onUsage: () => {} });

test("1 · THE PLAN: from pasted words, with dates and searches a month said to be estimates; no words: it says where to get them", async () => {
  const b = box(), J = planJob({ ...common, ...b, d: { productOf: () => ({ site: "https://right.example" }), saveFile: b.saveFile }, aiArgs: ai(null), buyer: () => ({}) }); assert.match((await J.press.map("p", {})).refused, /Find words/);
  const r = await J.press.map("p", { words: "bread,900\nbread oven,300\nbread oven price,90\nbread flour,200\nbread flour types,80\nhow long to bake bread,70", perWeek: "9" }); assert.match(r.line, /have a date in the next 30 days/); assert.equal(b.files.plan.perWeek, 5); const v = J.view("p"); assert.match(v.sections[0].read, /the words you pasted, 6 words\. Searches a month are estimates/); assert.match(v.sections[1].read, /A plan, not a promise/); assert.equal(v.sections[1].table.rows.length, b.files.plan.calendar.length); assert.equal(v.download.name, `content-plan-${DAY}.csv`);
});
test("2 · PAGES FROM A TABLE are files with a list page and a sitemap; never for another site; a row that made no page is named", async () => {
  const b = box(), J = planJob({ ...common, ...b, d: { productOf: () => ({ site: "https://right.example" }), saveFile: b.saveFile }, aiArgs: ai(null), buyer: () => ({}) }), csv = "city,street,evening,park\nLeeds,12 High Street,Mondays from seven,behind the old mill\nYork,3 Castle Row,Saturdays at noon,next to the station\nHull,,Sundays,by the docks", template = "# Bread course in {{city}}\nWe bake at {{street}}. The course runs {{evening}}. You can park {{park}}.";
  assert.match((await J.press.table("p", { table: csv, template, base: "https://other.example/c/" })).refused, /your own site/); assert.equal(Object.keys(b.saved).length, 0);
  const r = await J.press.table("p", { table: csv, template, base: "https://right.example/c/", hubTitle: "Courses" }); assert.match(r.line, /^2 pages, one list page and a sitemap.*1 rows made no page/); const names = Object.keys(b.saved); assert.equal(names.length, 4); assert.ok(names.some((n) => /sitemap/.test(n))); const s = J.view("p").sections[0]; assert.equal(s.table.rows.length, 2); assert.match(s.lines[0].line, /Row 4/);
});
test("3 · THE STORE'S OWN FILE: the client's measured numbers with their days; a file of something else is refused", async () => {
  const b = box({ aso: { current: "apple:1", apps: { "apple:1": { id: "1", store: "apple", country: "us", listing: { title: "A" } } } } }), J = asoWatch({ ...common, ...b, d: {}, buyer: () => ({}), getJson: async () => null, aiArgs: ai(null) }); assert.match((await J.press.console("p", { console: "a,b\n1,2" })).refused, /Date column/);
  const r = await J.press.console("p", { console: "Date,Impressions,Product Page Views,Total Downloads\n2026-12-01,1000,100,10\n2026-12-02,1000,100,30" }); assert.equal(r.line, "2026-12-01 to 2026-12-02: 2,000 times shown, 200 page views, 40 downloads."); const s = J.sections("p").at(-1); assert.match(s.read, /App Store Connect.*Measured by the store/); assert.deepEqual(s.table.rows[0].slice(3), ["10%", "20%"]);
  assert.equal(reviewsUrl("9", "gb", 2), "https://itunes.apple.com/gb/rss/customerreviews/page=2/id=9/sortBy=mostRecent/json");
});
const P = { name: "Right Café", street: "12 High Street", city: "Leeds", postcode: "LS1 4AB", country: "GB", phone: "+44 113 496 0123", website: "https://right.example", keywords: "coffee shop, brunch" };
const local = (live, getHtml = async () => null) => { const b = box({ local: { profile: P } }); return { b, J: localMore({ ...common, ...b, d: { productOf: () => ({ site: P.website, name: P.name }), saveFile: b.saveFile }, buyer: () => ({ live }), getHtml, getJson: async () => null, aiArgs: ai(null) }) }; };
test("4 · THE GOOGLE LISTING is scored beside those above it; a listing of another business is never taken for the client's", async () => {
  const me = { title: P.name, phone: P.phone, cid: "1", category: "Cafe", rating: { value: 4.5, votes_count: 3 } }, live = (own) => async (p, t) => ({ ok: true, result: [{ items: /maps/.test(p) ? [{ cid: "9", rank_group: 1, title: "Big Café" }] : [/^cid:/.test(t.keyword) ? { title: "Big Café", cid: "9", description: "x".repeat(200), category: "Cafe", rating: { votes_count: 400, value: 4.8 } } : own] }] });
  const w = local(live(me)), r = await w.J.press.profile("p"); assert.match(r.line, /^Your listing: \d+ of 100 points; the businesses above you: \d+/); const k = w.b.files.local.profileCheck; assert.deepEqual([k.rivals[0].name, k.me.votes, k.rivals[0].votes], ["Big Café", 3, 400]); assert.ok(k.rivals[0].score > k.me.score);
  assert.match((await local(live({ title: "Wrong Café", phone: "1" })).J.press.profile("p")).refused, /shows no listing of your business/); assert.match((await local(async () => ({ ok: false, why: "cap" })).J.press.profile("p")).refused, /cap/);
});
test("5 · WEBSITES THAT NAME THE BUSINESS: each opened and compared; its own site, Google's pages and pages that do not name it are left out", async () => {
  const urls = ["https://right.example/", "https://www.google.com/x", "https://yell.example/a", "https://old.example/b", "https://other.example/c", "https://shut.example/d"], pages = { [urls[2]]: "<p>Right Café, 12 High Street, Leeds LS1 4AB</p><p>0113 496 0123</p>", [urls[3]]: "<p>Right Café, Leeds</p><p>0113 999 8888</p>", [urls[4]]: "<p>Nothing here</p>" };
  const w = local(async () => ({ ok: true, result: [{ items: urls.map((url) => ({ type: "organic", url })) }] }), async (u) => pages[u] ?? null), r = await w.J.press.cites("p"); assert.equal(r.line, "2 websites name your business; 1 show another phone or address. 1 could not be read at all."); assert.deepEqual(w.b.files.local.cites.rows.map((x) => [x.site, x.opened, x.phone ?? null]), [["yell.example", true, true], ["old.example", true, false], ["shut.example", false, null]]);
});
test("6 · TITLES FOR MANY PAGES: before and after in one table, a marked product feed; a number the page does not hold is refused; a page that does not open is named", async () => {
  const S = "https://shop.example", b = box(), ask = async (o) => ({ data: /mug/.test(o.body.page.address) ? { titles: ["Blue mug for tea"], descriptions: ["A blue mug that holds your tea."] } : { titles: ["500 cups sold"], descriptions: ["500 cups."] } }), html = (t) => `<title>${t}</title><p>${t} and tea</p>`;
  const J = siteToolsJob({ ...common, ...b, d: { productOf: () => ({ site: S }), siteScan: () => null }, aiArgs: ai(ask), fetchImpl: async (u) => (/robots/.test(u) ? new Response("User-agent: *\nAllow: /") : /gone/.test(u) ? new Response("", { status: 404 }) : new Response(html(/mug/.test(u) ? "Mug" : "Cups"))), pageOf: (url, h) => ({ url, title: /<title>(.*?)</.exec(h)[1], description: "", h1: "", text: h.replace(/<[^>]+>/g, " "), html: h }) });
  const r = await J.press.texts("p", { pages: `${S}/products/mug\n${S}/cups\n${S}/gone\nhttps://other.example/x` }); assert.match(r.line, /^1 pages have a new title/); const t = b.files.site.texts; assert.deepEqual([t.rows[0].was, t.rows[0].title], ["Mug", "Blue mug for tea"]); assert.equal(t.lost.length, 2); assert.ok(t.lost.some((x) => /gone answered 404/.test(x))); const s = J.view("p").sections.find((x) => /New titles/.test(x.title)); assert.equal(s.ready.length, 2); assert.match(s.ready[1].text, /trained_algorithmic_media:/); assert.match(s.read, /Nothing on your site changed/);
  const many = Array.from({ length: 101 }, (_, i) => `${S}/products/mug-${i}`).join("\n"), same = await J.press.texts("p", { pages: many }); assert.match(same.line, /^1 pages have/); assert.equal(b.files.site.texts.lost.length, 99); assert.match(b.files.site.texts.lost[0], /same as another page's/);
});
test("7 · A VIDEO DRAFT: scored by rules, written better by the client's AI, the better one scored by the same rules; a thumbnail is plain and safe", async () => {
  const b = box(), ask = async () => ({ data: { titles: ["Sourdough starter for beginners: feed it right"], description: "How to feed a sourdough starter, step by step.\n\n#sourdough", tags: ["sourdough starter", "sourdough"], hashtags: ["sourdough"] } }), mk = (a) => tubeJob({ ...common, ...b, d: { youtube: () => null }, buyer: () => ({ off: () => "off" }), aiArgs: ai(a) });
  const J = mk(ask); assert.match((await J.press.check("p", { title: "My video" })).refused, /the search this video is for/); const c = await J.press.check("p", { title: "My video", word: "sourdough starter" }); assert.match(c.line, /^\d+ of 100\. \d+ points to fix/); const low = b.files.tube.checked.score; assert.equal(J.view("p").score, low);
  assert.match((await mk(null).press.better("p", { title: "My video", word: "sourdough starter" })).refused, /Connect your AI/); const r = await J.press.better("p", { title: "My video", word: "sourdough starter" }); assert.equal(r.ok, true, r.refused); assert.ok(b.files.tube.better.best.score > low); assert.ok(r.line.includes(`scored ${low}`));
  const h = thumbHtml({ text: "<b>Bread</b>", small: "in 5 steps", layout: 2, color: "#aa0000" }); assert.match(h, /1280px;height:720px;background:#aa0000/); assert.match(h, /&lt;b&gt;Bread/); assert.match(h, /<p>in 5 steps/);
});
test("8 · PINTEREST WORDS: searches where a Pinterest page stands in Google's first twenty, said to be Google's numbers; nothing found is said", async () => {
  let items = [{ keyword_data: { keyword: "bread tin ideas", keyword_info: { search_volume: 880 } }, ranked_serp_element: { serp_item: { rank_group: 3, url: "https://www.pinterest.com/x" } } }], sent; const b = box(), J = searchMore({ ...common, ...b, d: { productOf: () => ({ name: "R", site: "https://right.example", subject: "bread" }) }, getHtml: async () => null, buyer: () => ({ live: async (p, t) => { sent = t; return { ok: true, result: [{ items }] }; } }) });
  const r = await J.pinterest.press.words("p", { pinCountry: "gb" }); assert.match(r.line, /^1 searches with "bread"/); assert.equal(sent.target, "pinterest.com"); const s = J.pinterest.sections("p")[0]; assert.deepEqual(s.table.rows[0].slice(0, 3), ["bread tin ideas", "880", 3]); assert.match(s.read, /Google's, not Pinterest's/); assert.ok(JSON.stringify(sent.filters).includes("% bread %") && !JSON.stringify(sent.filters).includes("%bread%"), "asked for the whole word"); items = [...items, { ...items[0], keyword_data: { keyword: "gingerbreadman", keyword_info: { search_volume: 9900 } } }]; assert.match((await J.pinterest.press.words("p", { pinCountry: "gb" })).line, /^1 searches/, "letters inside another word are not the subject"); items = []; assert.match((await J.pinterest.press.words("p", { pinCountry: "gb" })).refused, /No search with "bread"/);
});
test("9 · A COMPETITOR'S BEST PAGES AND WORDS, and the numbers as a sheet with source and day", async () => {
  const files = {}, J = seoJobs({ pread: (i, n, f) => structuredClone(files[n] ?? f), pwrite: (i, n, x) => { files[n] = structuredClone(x); }, productOf: () => ({ name: "R", site: "https://right.example" }), sitePages: () => [], gscSite: () => null, phrases: () => [], asked: () => [], keys: { get: () => "", saved: () => false }, ai: { key: () => "", allowed: () => true, add() {} }, dfs: { ledger: () => ({}), save() {}, settings: () => ({ on: true, capDay: 1, capMonth: 5 }), creds: { login: () => "a", password: () => "b" } }, engines: { read: () => ({}), write() {}, cap: () => 1 }, now: () => NOW, pace: async () => {},
    fetchImpl: async (u) => new Response(JSON.stringify({ status_code: 20000, tasks: [{ status_code: 20000, cost: 0.01, result: [{ items: /relevant_pages/.test(u) ? [{ page_address: "https://one.example/fees", metrics: { organic: { etv: 41.7, count: 12 } } }] : [{ keyword_data: { keyword: "oet fee", keyword_info: { search_volume: 500 } }, ranked_serp_element: { serp_item: { rank_group: 2, url: "https://one.example/fees" } } }] }] }] })) });
  const r = await J.press("p", "gap", "pages", { one: "one.example", country: "gb" }), t = r.view.sections; assert.deepEqual(t[0].table.rows, [["https://one.example/fees", "42", "12"]]); assert.deepEqual(t[1].table.rows[0], ["oet fee", "500", 2, "https://one.example/fees"]); assert.match(t[0].read, /estimates/);
  const b = box(), R = reportJob({ ...common, ...b, d: { numbers: () => [{ key: "a", what: "Pages", number: 7, kind: "measured", source: "your site", on: DAY }], worse: () => [], saveFile: b.saveFile, productOf: () => ({ name: "R" }) }, aiArgs: ai(null) }), s = await R.press.sheet("p"); assert.equal(s.file.name, `numbers-${DAY}.csv`); assert.match(String(b.saved[s.file.name]), /^\ufeff[\s\S]*Pages[\s\S]*7[\s\S]*measured[\s\S]*your site[\s\S]*2026-12-20/);
});
test("11 · A LONG ADDRESS breaks inside the line, so a phone screen never grows wider than the phone", () => {
  assert.match(readFileSync(new URL("../desktop/ui.html", import.meta.url), "utf8"), /^p,li,h2,h3,h4,label\{overflow-wrap:anywhere\}/m);
});

test("10 · A PICTURE needs a browser on this computer: none, or one that does not start, gives no picture, never a broken file", async () => {
  assert.equal(await drawPng("<p>x</p>", { width: 10, height: 10, exe: null }), null); assert.equal(await drawPng("<p>x</p>", { width: 10, height: 10, exe: "C:/no/such/browser.exe", timeoutMs: 2000 }), null);
});
test("12 · A PAGE IS READ AS PEOPLE SEE IT: signs are letters, not codes, and a description is not cut at its apostrophe", () => {
  const p = pageOf("https://shop.example/x", `<title>Women&#39;s shoe &amp; insole</title><meta property="og:description" content="other"><meta content="A women's shoe > all day" name="description"><h1>It&#x27;s new</h1><p>Tea &lt; 5</p>`);
  assert.deepEqual([p.title, p.description, p.h1], ["Women's shoe & insole", "A women's shoe > all day", "It's new"]); assert.match(p.text, /Tea < 5/);
  assert.equal(pageOf("u", "<meta name='description' content='say \"hi\"'>").description, "say \"hi\""); assert.equal(pageOf("u", "<p>x</p>").description, ""); assert.equal(readPage("https://a.example/", '<meta name="description" content="A women\'s shoe">').description, "A women's shoe");
});
