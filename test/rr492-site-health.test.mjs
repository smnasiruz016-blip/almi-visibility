/* RR-492 · THE SITE CHECK FINDS WHAT THE AUDIT OF 20 DEC PLANTED (WEB-01…07, 10, 11, 14, AEO-05). The site is a stand-in: every address is
 * answered by the function below, nothing leaves this computer. Each planted fault has its own line; each gate was seen RED first
 * (helpers/rr492-faults.mjs puts the fault in the CODE and expects the named test to fail). */
import test from "node:test";
import assert from "node:assert/strict";
import { readSite } from "../desktop/site-read.mjs";
import { seoCheck, linksCheck, languagesCheck, geoCheck } from "../desktop/features.mjs";
import { scoreCard } from "../desktop/product-check.mjs";
import { codeFault, likeness, robotsLine, sitemapXml, siteHealth } from "../desktop/site-health.mjs";

const O = "https://www.shop.example", ON = "2026-12-20T10:00:00.000Z";
const LONG = "Our nurses practise every week with a real timer and a tutor who reads each answer. The plan covers listening reading writing and speaking with clear notes after each task so you always know what to do next and why it matters for your score on the day of the exam itself".split(" ");
const page = (title, text, { head = "", lang = ' lang="en"', canonical = null, links = [] , path = "/" } = {}) => `<!doctype html><html${lang}><head><title>${title}</title><meta name="description" content="${title}: what this page gives you, in one plain line for search."><meta name="viewport" content="width=device-width"><link rel="canonical" href="${canonical ?? `${O}${path}`}">${head}</head><body><h1>${title}</h1><p>${text}</p>${links.map((l) => `<a href="${l}">${l}</a>`).join(" ")}</body></html>`;
function site({ pages = {}, robots = "User-agent: *\nDisallow: /private\n\nUser-agent: GPTBot\nDisallow: /\n", sitemap = [], moves = {}, heads = {}, hits = [] }) {
  const fetchImpl = async (u, o = {}) => {
    const x = new URL(u); hits.push(x.href); assert.equal(o.redirect, "manual", "a redirect was followed unseen");
    const ans = (b, status = 200, h = {}) => new Response(status >= 300 && status < 400 ? null : b, { status, headers: { "content-type": "text/html", ...h } });
    if (x.hostname === "shop.example") return ans(null, 301, { location: `${O}${x.pathname}` });
    if (x.protocol === "http:") return ans(null, 301, { location: x.href.replace("http:", "https:") });
    if (x.hostname === "other.example") return ans("<html>other</html>");
    if (x.pathname === "/robots.txt") return ans(`${robots}\nSitemap: ${O}/sitemap.xml`, 200, { "content-type": "text/plain" });
    if (x.pathname === "/sitemap.xml") return ans(`<urlset>${sitemap.map((p) => `<url><loc>${O}${p}</loc></url>`).join("")}</urlset>`, 200, { "content-type": "application/xml" });
    if (moves[x.pathname]) return ans(null, 301, { location: moves[x.pathname] });
    return pages[x.pathname] ? ans(pages[x.pathname], 200, heads[x.pathname]) : ans("gone", 404);
  };
  return { fetchImpl, hits };
}
const read = (s, url = `${O}/`, more = {}) => readSite({ url, fetchImpl: s.fetchImpl, paceMs: 0, sleep: async () => {}, on: ON, resolve: async () => [{ address: "93.184.216.34", family: 4 }], ...more });
const issue = (r, id) => { const i = r.health.issues.find((x) => x.id === id); assert.ok(i, `the site check did not report "${id}"`); return i; };

const planted = () => site({
  sitemap: ["/", "/a", "/b", "/copy-1", "/copy-2", "/wrong", "/orphan", "/hidden", "/private/x", "/dead", "/en", "/de"],
  moves: { "/c1": "/c2", "/c2": "/c3", "/c3": "/a", "/round": "/round2", "/round2": "/round", "/old": "/nowhere" },
  heads: { "/hidden": { "x-robots-tag": "noindex" } },
  pages: {
    "/": page("Nurse exam practice home", "Start here.", { links: ["/a", "/b", "/copy-1", "/copy-2", "/wrong", "/hidden", "/c1", "/round", "/old", "/missing", "/en", "/de", "/app"] }),
    "/a": page("Same title here", `Listening practice for nurses. ${LONG.slice(0, 25).join(" ")} audio parts`, { path: "/a", head: '<img src="http://shop.example/pic.png">' }),
    "/b": page("Same title here", "Prices and plans for schools, with invoices and yearly terms.", { path: "/b" }),
    "/copy-1": page("First copy", LONG.join(" "), { path: "/copy-1" }),
    "/copy-2": page("Second copy", LONG.map((w, i) => (i % 10 === 5 ? "different" : w)).join(" "), { path: "/copy-2" }),
    "/wrong": page("Wrong canonical", "This page names a main address that does not exist at all.", { path: "/wrong", canonical: `${O}/not-there` }),
    "/orphan": page("Listening practice for hospital nurses", "Nobody links here, though the sitemap lists it.", { path: "/orphan" }),
    "/hidden": page("Hidden by the server", "The server header hides this page.", { path: "/hidden" }),
    "/en": page("English version", "One way only.", { path: "/en", head: `<link rel="alternate" hreflang="en-UK" href="${O}/en"><link rel="alternate" hreflang="de" href="${O}/de">` }),
    "/de": page("Deutsche Seite", "Kein Link zurück.", { path: "/de", lang: "" }),
    "/app": '<!doctype html><html lang="en"><head><title>App page that needs scripts</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>',
  },
});

test("WEB-01 · a site typed without www is read at its real address; a move to another site is never followed", async () => {
  const s = planted(), r = await read(s, "https://shop.example/");
  assert.equal(r.ok, true, r.why); assert.equal(r.origin, O); assert.ok(r.pages.length > 5);
  const away = site({ pages: { "/": page("Home page of the shop", "x") } }), f = async (u, o) => (new URL(u).hostname === "gone.example" ? new Response(null, { status: 301, headers: { location: "https://other.example/" } }) : away.fetchImpl(u, o));
  const x = await read({ fetchImpl: f }, "https://gone.example/"); assert.equal(x.ok, false, "another site was read as the client's own");
});

test("WEB-01 · a site of 225 pages is read whole, and the count is the sitemap's", async () => {
  const pages = { "/": page("Big site home page", "Home.", { links: Array.from({ length: 224 }, (_, i) => `/p${i}`) }) };
  for (let i = 0; i < 224; i++) pages[`/p${i}`] = page(`Page number ${i} of the shop`, `Text ${i}.`, { path: `/p${i}` });
  const r = await read(site({ pages, sitemap: Object.keys(pages) }));
  assert.equal(r.pages.length, 225); assert.equal(r.health.complete, true);
  const line = seoCheck(r, scoreCard({ site: r, on: ON })).lines.find((l) => l.ready?.some((x) => x.label === "sitemap.xml")); if (line) assert.equal((line.ready[0].text.match(/<loc>/g) ?? []).length, 225);
  assert.equal((sitemapXml(r.health.pages).match(/<loc>/g) ?? []).length, 225);
});

test("WEB-01 · a page that is empty until JavaScript runs is said, and read after it ran when the app can", async () => {
  const r = await read(planted()); assert.match(issue(r, "needs-script").lines[0], /\/app$/);
  const ran = await read(planted(), `${O}/`, { render: async () => page("App page that needs scripts", "The words arrived after the script ran, and they are read here.", { path: "/app" }) });
  assert.match(ran.pages.find((p) => p.url.endsWith("/app")).lead.join(" "), /arrived after the script ran/); assert.match(issue(ran, "needs-script").lines[0], /after JavaScript ran/);
});

test("WEB-03 · a dead link, a 3-jump chain, a circle and a move to a dead page are each named with the page they stand on", async () => {
  const r = await read(planted()), to = (p) => r.brokenLinks.find((b) => b.to === `${O}${p}`);
  assert.equal(to("/missing").from, `${O}/`); assert.equal(to("/missing").status, 404); assert.equal(to("/old").status, 404); assert.ok(!to("/c1"), "a chain that arrives is not a dead link");
  assert.match(issue(r, "chain").lines.find((l) => l.includes("/c1")), /3 jumps → https:\/\/www\.shop\.example\/a — linked from https:\/\/www\.shop\.example\/$/);
  assert.match(issue(r, "loop").lines.join(), /\/round/);
  const shown = linksCheck(r).lines.map((l) => l.line).join("\n"); for (const w of ["/missing", "3 jumps", "/round", "/orphan"]) assert.ok(shown.includes(w), w);
});

test("WEB-04 + WEB-05 · a shared title, a near copy (10% of the words changed) and a canonical to a dead page are flagged; different pages are not", async () => {
  const r = await read(planted());
  assert.match(issue(r, "same-title").lines[0], /\/a, https:\/\/www\.shop\.example\/b/);
  assert.equal(issue(r, "near-copy").count, 1); assert.match(issue(r, "near-copy").lines[0], /copy-1 and .*copy-2: \d\d% the same/);
  assert.match(issue(r, "canonical-wrong").lines.join(), /\/wrong: its canonical points to .*\/not-there, which does not open \(404\)/); assert.equal(issue(r, "canonical-wrong").count, 1);
  assert.ok(likeness(LONG, "prices and plans for schools with invoices and yearly terms".split(" ")) < 0.2);
});

test("WEB-06 + WEB-07 · the server's noindex header, the blocked page with its robots line, and the dead sitemap address each carry the right reason", async () => {
  const s = planted(), r = await read(s);
  assert.match(issue(r, "noindex-header").lines[0], /\/hidden$/); assert.match(issue(r, "noindex-sitemap").lines[0], /X-Robots-Tag header/);
  assert.match(issue(r, "blocked-sitemap").lines[0], /\/private\/x \(robots\.txt line: "Disallow: \/private"\)/); assert.ok(!s.hits.some((h) => h.includes("/private")), "a page robots.txt forbids was read");
  assert.match(issue(r, "dead-sitemap").lines.join(), /\/dead \(404\)/); assert.ok(!r.pages.some((p) => p.url.endsWith("/hidden")), "a hidden page was scored");
});

test("WEB-10 · a one-way language link and en-UK are flagged, and the Languages screen opens when a page sets no language", async () => {
  const r = await read(planted());
  assert.match(issue(r, "lang-code").lines[0], /en-GB/); assert.match(issue(r, "lang-return").lines[0], /\/en points to .*\/de \(de\), but that page does not point back/);
  const L = languagesCheck(r, ["en"]); assert.ok(!L.lines.some((l) => /Norwegian/.test(l.line)), "no language set is not Norwegian"); assert.ok(L.lines.some((l) => /en-GB/.test(l.line)));
  for (const ok of ["en", "en-GB", "de-AT", "zh-Hant", "zh-Hant-TW", "x-default", "ur", "ar"]) assert.equal(codeFault(ok), null, ok);
  for (const bad of ["en-UK", "xx", "en-ZZ", "english", "en_GB", "en-EU"]) assert.ok(codeFault(bad), bad);
});

test("WEB-11 + WEB-14 · the page nobody links to is flagged with at least three places to link from; files over http are named", async () => {
  const s = planted(), r = await read(s), o = issue(r, "orphan"); assert.deepEqual(o.lines, [`${O}/orphan`]);
  assert.ok(o.ideas.length >= 3, `${o.ideas.length} ideas`); assert.ok(o.ideas.every((i) => i.anchor === "Listening practice for hospital nurses" && i.to === `${O}/orphan`)); assert.ok(o.ideas.some((i) => i.from === `${O}/a`));
  assert.match(issue(r, "mixed").lines[0], /http:\/\/shop\.example\/pic\.png/);
  const cut = siteHealth({ start: `${O}/`, raw: [{ url: `${O}/x`, html: page("A page on its own", "x"), links: [] }], complete: false }); assert.ok(!cut.issues.some((i) => i.id === "orphan") && cut.note, "no orphan is claimed when pages were left unread");
});

test("WEB-02 · every finding has a level, its pages and a fix, most serious first", async () => {
  const r = await read(planted()), rank = { high: 0, medium: 1, low: 2 }; for (const i of r.health.issues) assert.ok(i.severity in rank && i.fix.length > 15 && i.lines.length && i.count >= i.lines.length, i.id);
  const order = r.health.issues.map((i) => rank[i.severity]); assert.deepEqual(order, [...order].sort());
  const lines = seoCheck(r, scoreCard({ site: r, on: ON })).lines.filter((l) => l.severity); assert.ok(lines.length >= 6 && lines.every((l) => /^(Serious|Medium|Small) · /.test(l.problem) && l.solution && l.ready.length));
});

test("AEO-05 · a blocked GPTBot is flagged with the exact robots.txt line", async () => {
  const r = await read(planted()), g = r.robots.aiAccess.find((b) => b.bot === "GPTBot"); assert.ok(g, "GPTBot was not checked"); assert.deepEqual([g.allowed, g.line, g.group], [false, "Disallow: /", "GPTBot"]);
  assert.ok(r.robots.aiAccess.filter((b) => b.bot !== "GPTBot").every((b) => b.allowed)); assert.match(geoCheck(r).lines.find((l) => l.line.startsWith("GPTBot")).line, /"Disallow: \/" under "User-agent: GPTBot"/);
  assert.equal(robotsLine("User-agent: *\nDisallow: /\nAllow: /open", "PerplexityBot", "/open/x").allowed, true);
});

test("A sound site gets none of these findings", async () => {
  const names = ["Listening tasks for nurses", "Writing letters step by step", "Prices for schools and teams"], texts = ["Hear a ward handover, then answer.", "Plan the letter before you write it.", "Pay by card or by invoice."], all = ["/", "/l", "/w", "/p"];
  const pages = { "/": page("Nurse exam practice home", "Start here.", { links: all }) }; names.forEach((n, i) => { const p = all[i + 1]; pages[p] = page(n, texts[i], { path: p, links: all }); });
  const r = await read(site({ pages, sitemap: all, robots: "User-agent: *\nAllow: /\n" })); assert.deepEqual(r.health.issues, []); assert.ok(r.robots.aiAccess.every((b) => b.allowed));
});
