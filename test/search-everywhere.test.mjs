/** SEARCH EVERYWHERE OPTIMIZATION (2 Jan 2027): the nine places in one free check. Each kind is proved by a fault it must see and a sound page it must
 *  pass; the whole job runs the app's real code over a stand-in site. With AV_LIVE=1 it also runs on two real sites (the network is never needed in CI). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { seoJobs } from "../desktop/seo-jobs.mjs";
import { geoCheck } from "../desktop/features.mjs";
import { msListingOf, listingScore } from "../desktop/aso.mjs";
import { NINE, TTFB, llmoLines, sxoLines, vseoLines, socialLines, localLines, storeLinksOf } from "../desktop/everywhere-job.mjs";
import { features, liteHome, pricing, EVERYWHERE } from "../site/pages.mjs";
import { faqSection } from "../site/home-sales.mjs";

const WORDS = Array.from({ length: 60 }, (_, i) => `letter${i}`).join(" ");
const page = (o = {}) => `<!doctype html><html><head><title>${o.title ?? "OET writing help | Right"}</title>${o.viewport === false ? "" : '<meta name="viewport" content="width=device-width, initial-scale=1">'}<meta name="description" content="Right is a tool for nurses.">${o.og === false ? "" : '<meta property="og:title" content="t"><meta property="og:description" content="d"><meta property="og:image" content="https://right.example/a.png">'}${o.head ?? ""}</head><body><h1>${o.h1 ?? "OET writing help"}</h1><p>${o.text ?? WORDS}</p>${o.body ?? ""}</body></html>`;
const P = (o = {}, url = "https://right.example/", ms = 100) => ({ url, ms, html: page(o) });
const ok = (lines, re) => { const l = lines.find((x) => re.test(x.line)); assert.ok(l, `no line ${re} in ${JSON.stringify(lines.map((x) => x.line))}`); return l.ok; };

test("LLMO · text that needs JavaScript, markup that says another thing, no sentence of what it is, and no date are each seen; a sound page passes", () => {
  const faq = (a) => `<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"How long is it?","acceptedAnswer":{"@type":"Answer","text":"${a}"}}]}</script>`, shown = "<h2>How long is it?</h2><p>It takes 45 minutes.</p>";
  const sound = llmoLines([P({ head: faq("It takes 45 minutes."), body: shown }), P({ body: '<p>Last checked 2026-12-01</p><time datetime="2026-12-01">1 Dec</time>' }, "https://right.example/a")], { brand: "Right" });
  assert.ok(sound.every((l) => l.ok === true), JSON.stringify(sound));
  const bad = llmoLines([P({ text: "", head: faq("It takes 90 minutes.").replace("x", "x") , body: shown }).html ? { url: "https://right.example/", ms: 1, html: page({ text: "", head: faq("It takes 90 minutes."), body: shown }).replace("Right is a tool for nurses.", "A tool.") } : null, P({}, "https://right.example/a")], { brand: "Right" });
  assert.equal(ok(bad, /almost no text until JavaScript/), false); assert.equal(ok(bad, /FAQ markup and the page say different/), false); assert.equal(ok(bad, /no sentence of the form/), false); assert.equal(ok(bad, /show no date/), false);
  assert.ok(bad.filter((l) => l.ok === false).every((l) => l.problem && l.solution));
  assert.equal(ok(llmoLines([P()], { brand: "Right" }), /nothing to compare/), null, "no markup is never a good mark");
});

test("SXO · a slow answer, a page not made for phones and a broken promise are each seen; the limit is web.dev's 800 ms", () => {
  assert.equal(TTFB.goodMs, 800); const sound = sxoLines([P(), P({}, "https://right.example/a", 300)]); assert.equal(sound.filter((l) => l.ok === false).length, 0); assert.equal(ok(sound, /Google's own speed test was not run yet/), null);
  const bad = sxoLines([P({ viewport: false, title: "Visa fees for Canada", h1: "Welcome" }, undefined, 1900), P({}, "https://right.example/a", 900)]);
  for (const re of [/more than 800 ms/, /not set up for phones/, /other words than their title/]) assert.equal(ok(bad, re), false); assert.match(bad.find((l) => /phones/.test(l.line)).ready[0].text, /width=device-width/);
});

test("VSEO, SOCIAL, LOCAL · faults are seen, and a site with no video or no place gets no good mark for it", () => {
  const yt = '<iframe src="https://www.youtube.com/embed/abc"></iframe>'; assert.equal(ok(vseoLines([P({ body: yt })]), /without VideoObject markup/), false); assert.ok(vseoLines([P()]).every((l) => l.ok === null)); assert.equal(ok(vseoLines([P()], { channel: "UC1" }), /does not link to your YouTube channel/), false); assert.equal(ok(vseoLines([P({ body: '<a href="https://www.youtube.com/@right">v</a>' })]), /links to your YouTube channel/), true);
  const s = socialLines([P({ og: false, body: '<a href="https://www.facebook.com/sharer/sharer.php?u=x">share</a>' })]); assert.equal(ok(s, /no full share card: \/ \(no og:title, og:description, og:image\)/), false); assert.equal(ok(s, /names none of your social profiles/), false, "a share button is not a profile"); assert.equal(ok(socialLines([P({ body: '<a href="https://www.linkedin.com/company/right">in</a>' })]), /profiles on: linkedin/), true);
  assert.deepEqual(localLines([P()]).map((l) => l.ok), [null]); assert.equal(ok(localLines([P({ body: '<a href="tel:+44123">call</a>' })]), /no business markup/), false);
  const biz = (x) => P({ head: `<script type="application/ld+json">${JSON.stringify({ "@type": "Dentist", name: "Right", telephone: "+44123", ...x })}</script>` }); assert.equal(ok(localLines([biz({})]), /lacks address/), false); assert.equal(ok(localLines([biz({ address: { streetAddress: "1 High St" } })]), /holds name, address and phone/), true); assert.equal(ok(localLines([biz({})], { nap: { score: 67, on: "2026-12-20" } }), /67% the same/), false);
});

const STORE = (long = "x".repeat(700), id = "9n1hkdnvtc7d") => `<head><meta name="description" content="${long}" /><meta property="og:title" content="Right &amp; Co - Free download and install on Windows | Microsoft Store" /><meta name="appstore:store_id" content="${id}" /></head>`;
test("ASO · the Microsoft Store's public page gives title and description; what it does not show stays unknown, never a fault; another app's page is refused", () => {
  const L = msListingOf(STORE(), { id: "9N1HKDNVTC7D" }); assert.deepEqual([L.title, L.long.length, L.id], ["Right & Co", 700, "9N1HKDNVTC7D"]);
  const r = listingScore(L); assert.equal(r.lines.find((l) => l.area === "Keywords").ok, null); assert.ok(!r.lines.some((l) => l.ok === false)); assert.ok(listingScore(msListingOf(STORE("short"))).lines.some((l) => l.ok === false && l.area === "Description"));
  assert.equal(msListingOf(STORE(), { id: "9AAAAAAAAAAA" }), null); assert.equal(msListingOf("<title>x</title>"), null);
  assert.deepEqual(storeLinksOf([P({ body: '<a href="https://apps.microsoft.com/detail/9N1HKDNVTC7D">a</a><a href="https://apps.microsoft.com/detail/9n1hkdnvtc7d?hl=en">b</a><a href="https://play.google.com/store/apps/details?id=com.right.app">c</a>' })]).map((s) => s.store), ["ms", "play"]);
});

const deps = ({ pages, robots = "User-agent: *\nAllow: /", files = {} }) => { const asked = []; let t = 0; return { asked, files, J: seoJobs({ now: () => Date.parse("2027-01-02T00:00:00Z") + (t += 5), pace: async () => {}, pread: (i, k, e) => structuredClone(files[k] ?? e), pwrite: (i, k, v) => { files[k] = structuredClone(v); }, productOf: () => ({ name: "Right", site: "https://right.example", subject: "" }), sitePages: () => [], gscSite: () => null, phrases: () => [], asked: () => [], keys: { get: () => null, saved: () => false }, ai: { key: () => null, allowed: () => false, add() {} }, dfs: { ledger: () => ({ spent: [] }), save() { throw new Error("nothing may be bought"); }, settings: () => ({}), creds: null }, engines: { read: () => ({}), write() {}, cap: () => 5 },
  fetchImpl: async (u) => { u = String(u); asked.push(u); const b = /robots\.txt$/.test(u) ? robots : pages[u]; return b === undefined ? new Response("no", { status: 404 }) : new Response(b, { status: 200, headers: { "content-type": /robots/.test(u) ? "text/plain" : "text/html" } }); } }) }; };

test("THE WHOLE JOB · nine kinds, each with its lines and its screen; five pages at most; nothing is bought; the count from before stands next to the new one", async () => {
  const links = Array.from({ length: 9 }, (_, i) => `<a href="/p${i}">p</a>`).join(""), pages = { "https://right.example/": page({ og: false, body: `${links}<a href="https://apps.microsoft.com/detail/9N1HKDNVTC7D">app</a>` }), "https://apps.microsoft.com/detail/9n1hkdnvtc7d?hl=en-us&gl=US": STORE("short") }; for (let i = 0; i < 9; i++) pages[`https://right.example/p${i}`] = page();
  const x = deps({ pages }), r = await x.J.press("p", "everywhere", "check", {}); assert.ok(r.ok, r.refused); assert.match(r.line, /of 9 kinds measured on 5 pages/);
  assert.equal(x.asked.filter((u) => /right\.example\/(?!robots)/.test(u)).length, 5); const [table, ...rest] = r.view.sections; assert.equal(table.table.rows.length, 9); assert.equal(rest.length, 9); assert.ok(rest.every((s) => s.lines.length));
  assert.equal(table.table.rows[0][2], "not read yet", "a site never checked has no SEO mark"); assert.equal(table.table.rows[6][2], "nothing to measure here", "no video on the site"); const aso = table.table.rows[5]; assert.match(aso[0], /^ASO/); assert.equal(aso[3], 1);
  pages["https://right.example/"] = pages["https://right.example/"].replace("</head>", '<meta property="og:title" content="t"><meta property="og:description" content="d"><meta property="og:image" content="https://right.example/a.png"></head>'); const again = (await x.J.press("p", "everywhere", "check", {})).view.sections[0].table.rows[7]; assert.deepEqual([again[3], again[4]], [1, 2], "the share card is fixed, the missing profiles are not");
  delete pages["https://apps.microsoft.com/detail/9n1hkdnvtc7d?hl=en-us&gl=US"]; const gone = (await x.J.press("p", "everywhere", "check", {})).view.sections[0].table.rows[5]; assert.deepEqual(gone.slice(2, 5), ["not read yet", "–", 1], "a store page that does not answer is not \"nothing to measure\"");
  const closed = deps({ pages, robots: "User-agent: *\nDisallow: /" }); assert.match((await closed.J.press("p", "everywhere", "check", {})).refused, /robots\.txt asks not to be read/); assert.ok(closed.asked.every((u) => /robots\.txt$/.test(u)));
});

test("GEO · a name that stands first or last in the titles is one name; titles without it are counted, never called other names", () => {
  const site = (titles) => ({ readOn: "2027-01-02", origin: "https://right.example", robots: { found: true, aiBots: {}, aiAccess: [] }, sitemap: { found: true, urls: 1 }, pages: titles.map((title, i) => ({ url: `https://right.example/${i}`, title, qa: [], facts: [], structuredTypes: [] })) });
  const line = (t) => geoCheck(site(t)).lines.find((l) => /name you|carry your name/.test(l.line)); assert.equal(line(["Right — honest tools", "Fees | Right", "Well-known visas - Right"]).ok, true);
  const bad = line(["Right — honest tools", "Fees | Right", "Visas for nurses", "A guide", "More"]); assert.equal(bad.ok, false); assert.match(bad.line, /^3 of 5 page titles do not carry your name \(Right\)/);
});

test("THE WORDS · the public pages use the umbrella name and list only kinds the app checks; local is an early version and stays off the list; the unsettled short name stands nowhere", () => {
  for (const html of [features(), pricing(), faqSection(), liteHome({ sales: true })]) { assert.match(html, /Search Everywhere Optimization/); assert.doesNotMatch(html, /\bIEO\b/); }
  assert.equal(NINE.length, 9); assert.deepEqual(EVERYWHERE.map(([h]) => h.split(":")[0]), NINE.filter((n) => n.id !== "local").map((n) => n.short)); for (const [h] of EVERYWHERE) assert.ok(features().includes(h) && liteHome({ sales: true }).includes(h), h);
});

test("LIVE · two real sites (AV_LIVE=1)", { skip: process.env.AV_LIVE !== "1" }, async () => {
  for (const [name, site] of [["AlmiWorld", "https://www.almiworld.com/"], ["AlmiVisibility", "https://almivisibility.almiworld.com/"]]) {
    const files = {}, J = seoJobs({ pread: (i, k, e) => files[k] ?? e, pwrite: (i, k, v) => { files[k] = v; }, productOf: () => ({ name, site, subject: "" }), sitePages: () => [], gscSite: () => null, phrases: () => [], asked: () => [], keys: { get: () => null, saved: () => false }, ai: { key: () => null, allowed: () => false, add() {} }, dfs: { ledger: () => ({ spent: [] }), save() {}, settings: () => ({}), creds: null }, engines: { read: () => ({}), write() {}, cap: () => 5 } });
    const r = await J.press("p", "everywhere", "check", {}); assert.ok(r.ok, r.refused); console.log(`${name}: ${r.line}`);
  }
});
