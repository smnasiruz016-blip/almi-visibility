/**
 * RR-493 · the site over time (WEB-15, WEB-16), redirect rules (WEB-18), own columns (WEB-17), spelling (WEB-19), llms.txt (AEO-14), pages that
 * compete (CNT-12), titles for many pages (ECO-02). Local only: made-up pages, no network, no key.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { scanRecord, compareScans, deadOf, bestHome, redirectRules, pickerOf, columnsOf, llmsText, competingPages, realMistakes, siteToolsJob } from "../desktop/site-tools.mjs";
import { readSite } from "../desktop/site-read.mjs";
import { siteHealth } from "../desktop/site-health.mjs";

const S = "https://shop.example", page = (path, title, text, extra = "") => ({ url: `${S}${path}`, html: `<html><head><title>${title}</title><meta name="description" content="About ${title}"><meta name="author" content="Ann">${extra}</head><body><nav>Menu</nav><h1>${title}</h1><span class="price sale">12.50</span><p>${text}</p></body></html>`, links: [`${S}/`] });
const long = (w) => Array.from({ length: 60 }, (_, i) => `${w}${i}`).join(" ");
const siteOf = (on, raw, { complete = true, dead = [] } = {}) => ({ ok: true, start: `${S}/`, readOn: on, pages: raw.map((p) => ({ url: p.url, title: /<title>(.*?)</.exec(p.html)[1], description: /content="(About[^"]*)"/.exec(p.html)[1], h1: [/<h1>(.*?)</.exec(p.html)[1]] })), health: siteHealth({ start: `${S}/`, raw, complete }), brokenLinks: dead });
const A = siteOf("2026-12-13T00:00:00Z", [page("/", "Home", long("a")), page("/tea", "Green tea", long("b")), page("/tea-2", "Green tea", long("c")), page("/old", "Old cups", long("d"))]);
const B = siteOf("2026-12-20T00:00:00Z", [page("/", "Home", long("a")), page("/tea", "Green tea", `${long("b")} more words here`), page("/tea-2", "Black tea", long("c")), page("/new", "New cups", long("e")), page("/new-2", "New cups", long("f"))], { dead: [{ from: `${S}/`, to: `${S}/old-cups`, status: 404 }, { from: `${S}/tea`, to: `${S}/old-cups`, status: 404 }, { from: `${S}/`, to: `${S}/zzz`, status: 404 }] });

test("1 · TWO CHECKS SIDE BY SIDE: new, fixed, still there; a page not read this time is never called fixed or gone", () => {
  const c = compareScans(scanRecord(A), scanRecord(B)); assert.ok(c.fixed.some((x) => x.id === "same-title" && /tea-2/.test(x.line))); assert.ok(c.fresh.some((x) => x.id === "same-title" && /new-2/.test(x.line)));
  assert.deepEqual(c.added.sort(), [`${S}/new`, `${S}/new-2`]); assert.deepEqual(c.gone, [`${S}/old`]);
  const tea = c.changed.find((p) => p.url === `${S}/tea`); assert.deepEqual(tea.what.map((w) => w.what), ["text"]); assert.deepEqual([tea.what[0].was, tea.what[0].now], ["64 words", "67 words"]); assert.deepEqual(c.changed.find((p) => p.url === `${S}/tea-2`).what.map((w) => [w.what, w.was, w.now])[0], ["title", "Green tea", "Black tea"]); assert.ok(!c.changed.some((p) => p.url === S));
  const part = siteOf("2026-12-20T00:00:00Z", [page("/", "Home", long("a"))], { complete: false }), p = compareScans(scanRecord(A), scanRecord(part)); assert.equal(p.gone.length, 0); assert.ok(p.unread.length >= 1); assert.ok(!p.fixed.some((x) => /tea/.test(x.line)));
  assert.ok(!JSON.stringify(scanRecord(A)).includes("b40 b41"), "no page text is kept");
});

test("2 · REDIRECTS: each dead address once, with where it is linked from; the closest page, or the home page said plainly; four formats, no loop", () => {
  const d = deadOf(B); assert.deepEqual(d.map((x) => [x.url, x.from.length]), [[`${S}/old-cups`, 2], [`${S}/zzz`, 1]]);
  assert.deepEqual(bestHome(`${S}/old-cups`, B.pages, B.start), { to: `${S}/new`, sure: false }); assert.equal(bestHome(`${S}/zzz`, B.pages, B.start).none, true);
  const rows = [{ from: `${S}/old-cups?a=1`, to: `${S}/new` }, { from: `${S}/new`, to: `${S}/new/` }, { from: `${S}/a.b`, to: "https://other.example/x" }];
  assert.deepEqual(JSON.parse(redirectRules(rows, "vercel")).redirects.map((r) => [r.source, r.destination, r.permanent]), [["/old-cups", "/new", true], ["/a.b", "https://other.example/x", true]]);
  assert.equal(redirectRules(rows, "netlify").split("\n").length, 2); assert.match(redirectRules(rows, "apache"), /\^\/a\\\.b\$ https:\/\/other/); assert.equal(redirectRules(rows, "shopify").split("\n")[0], "Redirect from,Redirect to");
});

test("3 · OWN COLUMNS: tag, class, id, attribute, pattern; the matching end tag; a heavy or wrong pattern is refused", () => {
  const h = `<h1>Title &amp; more</h1><div class="box"><div>in</div>out</div><div id="t" class="price big">9.99</div><img src="a.png" alt="A cup"><meta name="author" content="Ann"><script>var price="<h1>no</h1>"</script><p>Order AB-123 now</p>`;
  const f = (p) => pickerOf(p).find(h); assert.deepEqual(f("h1"), ["Title & more"]); assert.deepEqual(f(".box"), ["in out"]); assert.deepEqual(f("div.price"), ["9.99"]); assert.deepEqual(f("#t"), ["9.99"]); assert.deepEqual(f("img@alt"), ["A cup"]); assert.deepEqual(f("meta[name=author]@content"), ["Ann"]); assert.deepEqual(f("/Order (\\w+-\\d+)/"), ["AB-123"]); assert.deepEqual(f(".none"), []);
  assert.match(pickerOf("/(a+)+b/").why, /too heavy/); assert.match(pickerOf("/(/").why, /cannot|not a pattern/); assert.match(columnsOf("").why, /at least one/); assert.deepEqual(columnsOf("Price: .price\nh1").cols.map((c) => c.name), ["Price", "h1"]);
});

test("4 · LLMS.TXT and COMPETING PAGES: every page once, sections by folder; two pages with a real share of one search; a trickle is left out", () => {
  const t = llmsText({ name: "Shop", about: "Tea and cups", pages: [{ url: `${S}/`, title: "Home", description: "Start" }, { url: `${S}/blog/a`, title: "A [x]", description: "" }, { url: `${S}/blog/b`, title: "B", description: "bb" }, { url: `${S}/lone/z`, title: "Z" }] });
  assert.match(t, /^# Shop\n\n> Tea and cups\n\n## Main pages\n/); assert.match(t, /## Blog\n\n- \[A x\]\(https:\/\/shop\.example\/blog\/a\)\n- \[B\]/); assert.equal((t.match(/^- /gm) ?? []).length, 4);
  const r = competingPages([{ keys: ["green tea", `${S}/tea`], impressions: 60, clicks: 3, position: 5 }, { keys: ["green tea", `${S}/tea-2`], impressions: 40, clicks: 1, position: 9 }, { keys: ["green tea", `${S}/`], impressions: 4, clicks: 0, position: 30 }, { keys: ["cups", `${S}/new`], impressions: 500, clicks: 9, position: 2 }, { keys: ["rare", `${S}/a`], impressions: 5 }, { keys: ["rare", `${S}/b`], impressions: 5 }]);
  assert.deepEqual(r.map((x) => [x.query, x.pages.map((p) => p.page)]), [["green tea", [`${S}/tea`, `${S}/tea-2`]]]);
});

const world = ({ ai = null, scan = B, scans = [], gsc = null } = {}) => { const files = {}, html = Object.fromEntries([page("/", "Home", long("a")), page("/tea", "Green tea", "This tea are very good and fresh. We recieve it each week. Water at 80 degrees keeps the taste soft and clean for everyone who drinks it."), page("/new", "New cups", long("e"))].map((p) => [p.url, p.html]));
  const d = { scan: () => scan, scans: () => scans, productOf: () => ({ name: "Shop", site: `${S}/` }), pageMs: 0, gscSite: () => (gsc ? "sc" : null), google: gsc ? { analytics: async () => gsc } : null };
  return { files, job: siteToolsJob({ load: () => files.site ?? {}, keep: (i, j, x) => { files.site = structuredClone(x); }, today: () => "2026-12-20", now: () => Date.parse("2026-12-20T00:00:00Z"), pace: async () => {}, fetchImpl: async (u) => (/robots\.txt$/.test(u) ? new Response("User-agent: *\nDisallow: /new\n", { status: 200 }) : html[u] ? new Response(html[u], { status: 200 }) : new Response("", { status: 404 })), hostOf: (u) => { try { return new URL(u).hostname; } catch { return null; } }, d, aiArgs: () => ({ key: ai ? "k" : null, ask: ai, allowed: () => true, onUsage: () => {} }), pageOf: (url, h) => ({ url, title: /<title>(.*?)</.exec(h)?.[1], description: "", h1: "", text: h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), html: h }), listOf: (t) => String(t ?? "").split(/[\n,]/).map((x) => x.trim()).filter(Boolean) }) }; };

test("5 · SPELLING: only words that really stand on the page; robots.txt obeyed; another site's address is not read; no key says so", async () => {
  assert.equal(realMistakes([{ wrong: "not there", right: "x" }, { wrong: "We recieve it", right: "We receive it", why: "spelling" }, { wrong: "same", right: "same" }], "Now We recieve it daily").length, 1);
  const w = world({ ai: async (o) => ({ data: { mistakes: /recieve/.test(o.body.text) ? [{ wrong: "We recieve it", right: "We receive it", why: "spelling" }, { wrong: "made up words", right: "made-up words", why: "grammar" }] : [] }, usage: { input: 1, output: 1 } }) }), r = await w.job.press.spelling("p", {}); assert.equal(r.ok, true, r.refused);
  assert.deepEqual(w.files.site.spelling.rows.map((x) => [x.url, x.right]), [[`${S}/tea`, "We receive it"]]); assert.ok(w.files.site.spelling.lost.some((l) => /\/new .*robots/.test(l)));
  assert.match((await world().job.press.spelling("p", {})).refused, /Connect your AI/); const other = await w.job.press.pick("p", { columns: "h1", pages: "https://elsewhere.example/x", part: "/tea" }); assert.match(other.refused, /None of these addresses is on your own site/); assert.ok(!w.files.site.pick);
});

test("6 · THE SCREEN: one check only says what comes next; two show what changed; each table names its source and day", async () => {
  assert.match((await world({ scans: [] }).job.press.compare("p")).refused, /Check your site first/); const one = world({ scans: [scanRecord(A)] }); assert.match((await one.job.press.compare("p")).refused, /One check is kept/); assert.match(one.job.view("p").sections[0].title, /One check/);
  const w = world({ scans: [scanRecord(A), scanRecord(B)], gsc: [{ keys: ["green tea", `${S}/tea`], impressions: 60, clicks: 3, position: 5 }, { keys: ["green tea", `${S}/tea-2`], impressions: 40, clicks: 1, position: 9 }] });
  assert.match((await w.job.press.compare("p")).line, /4 new, 3 fixed, 2 still there/); for (const p of ["redirects", "same", "llms"]) { const r = await w.job.press[p]("p", {}); assert.equal(r.ok, true, r.refused); }
  const v = w.job.view("p"); assert.ok(v.sections.length >= 5); for (const s of v.sections) assert.ok(/read|Made|Read|Written/.test(s.read) && /2026-12-/.test(s.read), s.title); assert.match(v.sections.map((s) => s.title).join("|"), /addresses that do not open/);
});

test("7 · A PAGE THAT STOPS HALF-WAY costs only itself: the rest is read, it is named as not read, and nothing is called gone", async () => {
  const cut = () => new Response(new ReadableStream({ start(c) { c.error(new Error("cut")); } }), { status: 200, headers: { "content-type": "text/html" } });
  const fetchImpl = async (u) => { const p = new URL(u).pathname; return p === "/robots.txt" ? new Response("User-agent: *", { status: 200 }) : p === "/sitemap.xml" ? new Response(`<urlset><url><loc>${S}/</loc></url><url><loc>${S}/cut</loc></url><url><loc>${S}/ok</loc></url></urlset>`, { status: 200 }) : p === "/cut" ? cut() : ["/", "/ok"].includes(p) ? new Response(page(p, "T" + p, long("q")).html, { status: 200, headers: { "content-type": "text/html" } }) : new Response("", { status: 404 }); };
  const r = await readSite({ url: `${S}/`, fetchImpl, paceMs: 0, sleep: async () => {}, resolve: async () => [{ address: "93.184.216.34", family: 4 }] }); assert.equal(r.ok, true, r.why); assert.equal(r.pages.length, 2); assert.ok(r.skipped.some((x) => x.url === `${S}/cut` && /half-way/.test(x.why))); assert.equal(r.health.complete, false);
});

test("8 · ONE TIMEOUT is not a dead page: it is asked again; a page that fails twice is named", async () => {
  const asked = {}; const fetchImpl = async (u) => { const p = new URL(u).pathname; asked[p] = (asked[p] ?? 0) + 1; if (p === "/never" || (p === "/slow" && asked[p] === 1)) throw new Error("no line"); return p === "/robots.txt" ? new Response("User-agent: *", { status: 200 }) : p === "/sitemap.xml" ? new Response("<urlset>" + ["/", "/slow", "/never"].map((x) => "<url><loc>" + S + x + "</loc></url>").join("") + "</urlset>", { status: 200 }) : ["/", "/slow"].includes(p) ? new Response(page(p, "T" + p, long("q")).html, { status: 200, headers: { "content-type": "text/html" } }) : new Response("", { status: 404 }); };
  const r = await readSite({ url: S + "/", fetchImpl, paceMs: 0, sleep: async () => {}, resolve: async () => [{ address: "93.184.216.34", family: 4 }] });
  assert.deepEqual(r.pages.map((x) => x.url).sort(), [S + "/", S + "/slow"]); assert.ok(asked["/never"] >= 2); assert.deepEqual(r.skipped.map((x) => x.url), [S + "/never"]);
});

test("9 · THE LINE GOES: six pages in a row without an answer end the reading; what was read stays, no page is called broken, and it is said", async () => {
  let up = true; const urls = ["/", ...Array.from({ length: 12 }, (_, i) => "/p" + i)];
  const fetchImpl = async (u) => { const p = new URL(u).pathname; if (!up) throw new Error("no line"); if (p === "/p2") up = false; return p === "/robots.txt" ? new Response("User-agent: *", { status: 200 }) : p === "/sitemap.xml" ? new Response("<urlset>" + urls.map((x) => "<url><loc>" + S + x + "</loc></url>").join("") + "</urlset>", { status: 200 }) : new Response(page(p, "T" + p, long("q")).html, { status: 200, headers: { "content-type": "text/html" } }); };
  const r = await readSite({ url: S + "/", fetchImpl, paceMs: 0, sleep: async () => {}, resolve: async () => [{ address: "93.184.216.34", family: 4 }] });
  assert.equal(r.stopped, true); assert.equal(r.pages.length, 4); assert.equal(r.skipped.length, 6); assert.deepEqual(r.brokenLinks, []); assert.ok(!r.health.issues.some((i) => /dead|broken|open/i.test(i.id))); assert.match(r.health.note, /after 4 pages.*No page is called broken/);
});
