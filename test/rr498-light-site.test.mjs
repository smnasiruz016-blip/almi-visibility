/**
 * RR-498 (owner, 22 Dec 2026: "the public website is too HEAVY … a page-weight budget … RED on the old site"). The sales site is run here and each page is
 * weighed as a phone gets it: the HTML brotli-compressed, plus every picture its HTML asks for at 412 px and 1.75 device pixels. Proof that the budget
 * bites: RR498_SITE=<a checkout of the old site> node --test test/rr498-light-site.test.mjs → the BUDGET tests are red (home 263 KB, download and pricing 87 KB).
 * The scores (Lighthouse needs a browser) are held by site/owner-lighthouse-gate.mjs.
 */
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import { createServer } from "node:http"; import { brotliCompressSync } from "node:zlib";
import { mkdtempSync, rmSync, readFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, resolve } from "node:path"; import { pathToFileURL, fileURLToPath } from "node:url";
const REPO = process.env.RR498_SITE ? resolve(process.env.RR498_SITE) : fileURLToPath(new URL("..", import.meta.url)), mod = (f) => import(pathToFileURL(join(REPO, f)).href);
const { createApp } = await mod("site/app.mjs"), P = await mod("site/pages.mjs"), S = await mod("site/home-sales.mjs");
const SETUP = "https://github.com/x/almivisibility-releases/releases/latest/download/AlmiVisibility-Setup.exe", BASE = "https://github.com/x/almivisibility-releases/releases/latest/download/";
let base, srv, dir;
before(async () => { dir = mkdtempSync(join(tmpdir(), "rr498-")); const h = createApp({ mode: "sales", env: { VISIBILITY_SETUP_URL: SETUP, VISIBILITY_UPDATE_BASE_URL: BASE }, dataDir: dir, fetchImpl: async () => new Response("", { status: 404 }), kvFetch: async () => new Response("", { status: 500 }) }); srv = createServer((q, r) => { h(q, r); }); await new Promise((r) => srv.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${srv.address().port}`; });
after(() => { srv.close(); rmSync(dir, { recursive: true, force: true }); });
/** the file a phone takes from a srcset: the smallest that covers 412 px × 1.75 less the page's edges */
const phonePick = (tag) => { const ss = /srcset="([^"]+)"/.exec(tag)?.[1]; if (!ss) return /src="([^"]+)"/.exec(tag)?.[1]; const c = ss.split(",").map((x) => x.trim().split(/\s+/)).map(([u, w]) => [u, parseInt(w, 10)]).sort((a, b) => a[1] - b[1]); return (c.find(([, w]) => w >= (412 - 34) * 1.75) ?? c.at(-1))[0]; };
async function weigh(path) {
  const html = await (await fetch(base + path)).text(), pics = [...new Set([...[...html.matchAll(/<img\b[^>]*>/g)].map((m) => phonePick(m[0])), ...[...html.matchAll(/<link rel="icon"[^>]*href="([^"]+)"/g)].map((m) => m[1])])].filter((u) => u?.startsWith("/"));
  let images = 0; for (const u of pics) { const r = await fetch(base + u), b = Buffer.from(await r.arrayBuffer()); assert.equal(r.status, 200, u); images += /svg|icon/.test(r.headers.get("content-type")) ? brotliCompressSync(b).length : b.length; }
  const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].reduce((a, m) => a + m[1].length, 0), kb = (n) => Math.round(n / 102.4) / 10;
  return { html, doc: kb(brotliCompressSync(html).length), css: kb(css), images: kb(images), total: kb(brotliCompressSync(html).length + images), tags: (html.match(/<[a-z]/g) ?? []).length };
}
/* KB: the page's HTML as sent, the CSS inside it, and everything a phone loads */
const BUDGET = { "/": { doc: 16, css: 26, total: 80 }, "/download": { doc: 7, css: 10, total: 32 }, "/pricing": { doc: 7, css: 10, total: 32 }, "/help/install": { doc: 6, css: 8, total: 20 } };
for (const [path, b] of Object.entries(BUDGET)) test(`BUDGET · ${path}: at most ${b.total} KB on a phone, ${b.doc} KB of it HTML with ${b.css} KB of CSS inside`, async () => {
  const w = await weigh(path); for (const k of ["doc", "css", "total"]) assert.ok(w[k] <= b[k], `${path} ${k}: ${w[k]} KB, the budget is ${b[k]} KB (${JSON.stringify({ ...w, html: undefined })})`);
});
test("BUDGET · nothing repaints without end: no endless animation on a page at rest, no blur filter", async () => {
  for (const p of ["/", "/download", "/pricing"]) { const { html } = await weigh(p), css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join(""); assert.doesNotMatch(css, /blur\(/, p); for (const m of css.matchAll(/([^{}]+)\{[^{}]*animation:[^;}]*infinite/g)) assert.match(m[1], /\.busy|\.meter/, `${p}: ${m[1]} never stops`); }
});
test("the big picture is asked for first and says its size; the small ones wait; no script but the page's own", async () => {
  const { html } = await weigh("/"), shot = /<img[^>]+app-home[^>]*>/.exec(html)[0];
  assert.match(shot, /srcset="[^"]*480w[^"]*1280w"/); assert.match(shot, /width="1600" height="1216"/); assert.match(shot, /fetchpriority="high"/);
  for (const m of html.matchAll(/<img[^>]+\/img\/brands\/[^>]*>/g)) assert.match(m[0], /loading="lazy"/);
  assert.deepEqual([...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]), ["/score.js"]);
});
test("EVERY CLAIM STAYS: the hero, both video sections, the day plan, the ten features, the plans, what is included, the FAQ, the languages, the last band, the no-promise line", () => {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), home = P.liteHome({ sales: true, scoreOn: true, ticket: "t", title: { on: true, ticket: "tt" }, installer: "/download/AlmiVisibility-Setup.exe" }), pricing = P.pricing({ sales: true });
  const has = (page, list) => { for (const x of list.flat(Infinity)) assert.ok(page.includes(esc(x)), x); };
  has(home, [S.HERO.headline, S.HERO.sub, S.HERO.score, S.HERO.buy, S.HERO.ticks, S.YT.heading, S.YT.sub, S.YT.example.before, S.YT.example.after, S.YT.cards.map((c) => [c.title, c.line, c.screen.map((r) => r[1])]), S.YT.fine]);
  has(home, [S.SOCIAL.heading, S.SOCIAL.sub, S.SOCIAL.honest, S.SOCIAL.cards.map((c) => [c.title, c.screen.map((r) => r[1])]), S.DAYS.eyebrow, S.DAYS.heading, S.DAYS.sub, S.DAYS.plan, S.DAYS.tag, S.DAYS.sleep, S.DAYS.fine, S.FAQ.map((x) => [...x]), S.FINAL_CTA.line, S.TRADEMARKS, S.DOWNLOAD.update]);
  has(home, [P.FEATURES.map((x) => [...x]), P.PLANS.map((p) => [`$${p.price}`, p.products, p.forWho]), S.PLANS_BAND.heading, S.PLANS_BAND.sub, P.LANGS, P.APP_LINE, P.KEEP_LINE, "See where your site stands", "It promises no ranking", "Every feature in every plan"]);
  has(pricing, [P.INCLUDES, P.MARKETING.pricingHeading, P.MARKETING.pricingLine, "Prices exclude VAT and sales tax"]);
});
test("SEO AND THE DOWNLOAD PATHS STAY: canonical, description, structured data, sitemap, robots, the installer, the manifest, the update package", async () => {
  for (const p of ["/", "/download", "/pricing", "/help/install"]) { const h = await (await fetch(base + p)).text(); assert.ok(h.includes(`<link rel="canonical" href="${P.ORIGIN}${p}">`), p); assert.match(h, /<meta name="description" content="[^"]{50,}">/); const ld = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])); assert.ok(ld[0]["@graph"].some((x) => x["@type"] === "SoftwareApplication" && x.offers.length === 4), p); if (p === "/") assert.equal(ld.find((x) => x["@type"] === "FAQPage").mainEntity.length, S.FAQ.length); assert.equal((h.match(/<h1\b/g) ?? []).length, 1); }
  const map = await (await fetch(`${base}/sitemap.xml`)).text(); for (const p of ["/", "/pricing", "/download", "/help/install", "/help/update"]) assert.ok(map.includes(`<loc>${P.ORIGIN}${p}</loc>`), p);
  assert.match(await (await fetch(`${base}/robots.txt`)).text(), /Sitemap: https:\/\/almivisibility\.almiworld\.com\/sitemap\.xml/);
  const go = async (p) => { const r = await fetch(base + p, { redirect: "manual" }); return [r.status, r.headers.get("location")]; };
  assert.deepEqual(await go("/download/AlmiVisibility-Setup.exe"), [302, SETUP]); assert.deepEqual(await go("/updates/packages/AlmiVisibility-1.15.54.zip"), [302, `${BASE}AlmiVisibility-1.15.54.zip`]);
  for (const f of ["/favicon.ico", "/brand/almiworld-logo.png", "/img/app-home.jpg"]) assert.equal((await fetch(base + f)).status, 200, `${f}: an address other sites and the published guides use`);
});
if (!process.env.RR498_SITE) test("slimCss keeps what the page uses, inside @media too, and nothing else; the deploy folder carries the new pictures", async () => {
  const { slimCss } = await mod("site/slim-css.mjs"), { importClosure } = await mod("site/owner-bundle.mjs"), { siteFiles } = await mod("tools/bundle-site.mjs");
  const css = `/* c */.a{color:red;} .gone,.a:hover{x:1} .a .gone{y:1} p>b{z:1} table.t{w:1} .f:has(#on:checked) .a{q:1} .a:not(.gone){n:1} @media (max-width:9px){.gone{x:1} .a{x:2}} @media (min-width:1px){.gone{x:1}} .busy .a{animation:go 1s infinite} @keyframes go{from{left:0}to{left:1px}} @keyframes old{from{left:0}to{left:1px}}`;
  assert.equal(slimCss(css, '<p class="a"><b></b><input id="on"></p><form class="f">', { keep: [".busy"] }), ".a{color:red}.a:hover{x:1}p>b{z:1}.f:has(#on:checked) .a{q:1}.a:not(.gone){n:1}@media (max-width:9px){.a{x:2}}.busy .a{animation:go 1s infinite}@keyframes go{from{left:0}to{left:1px}}");
  const read = (f) => { try { return readFileSync(join(REPO, f)).toString("utf8"); } catch { return null; } }, c = importClosure(["site/app.mjs"], read), t = new Set([...siteFiles()].map((f) => String(f).replace(/\\/g, "/")));
  for (const f of ["app-home-480.webp", "app-home-720.webp", "app-home-960.webp", "app-home-1280.webp", "almiworld-logo-80.webp", "almiworld-logo.png", "icon-48.png"]) { assert.ok(c.has(`site/img/${f}`), `owner-bundle: ${f}`); assert.ok([...t].some((x) => x.endsWith(`site/img/${f}`)), `bundle-site: ${f}`); }
});
