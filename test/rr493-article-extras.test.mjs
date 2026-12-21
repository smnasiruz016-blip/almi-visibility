/**
 * RR-493 · CNT-04 and CNT-05: an article links to the client's own pages that really open (never a made-up address), carries a cover picture
 * with alt text to WordPress, and goes out at the chosen time. WordPress here is a stand-in that answers as its REST handbook says. Local only.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { linkable, placeLinks, openNow, nearest, timeHasCome, TIME, coverPicture, coverHtml, pageName } from "../desktop/article-extras.mjs";
import { publishDraft } from "../desktop/publish.mjs";
import { articlesApp, BLOG_FILE } from "../desktop/articles-app.mjs";
import { checkStep } from "../desktop/setup.mjs";

const O = "https://ex.com", P = (path, title) => ({ url: `${O}${path}`, title });
const ART = `<main><article class="av-article"><h1>Referral letter mistakes</h1><p class="byline">By X</p><section class="answer"><h2>Q</h2><p>A referral letter must be short. Read the <a href="https://src.example/a">case notes</a> first.</p></section><section><h2>Fix it</h2><p>Nurses who practise the speaking role play also write better. Book a test date early.</p><ul><li>Choose case notes that matter.</li></ul></section><section class="faq"><h2>Questions</h2><p>Is the listening test hard?</p></section></article></main>`;

test("1 · LINKS IN THE ARTICLE'S OWN SENTENCES: only this site's real pages; never itself, home, an account page or another site; never inside another link, a heading or the questions; each page once", () => {
  const pages = linkable([P("/", "Home"), P("/login", "Log in"), P("/art", "This article"), { url: "https://other.com/x", title: "Referral letter help" }, P("/referral-letter", "Referral letter guide | Ex"), P("/role-play", "Speaking role play practice"), P("/case-notes", "Case notes explained"), P("/case-notes/", "Case notes explained"), P("/hidden", "Test date hidden"), P("/listening", "Listening test")].map((p) => (p.url.endsWith("/hidden") ? { ...p, noindex: true } : p)), { self: `${O}/art`, origin: O });
  assert.deepEqual(pages.map((p) => p.url.slice(O.length)), ["/referral-letter", "/role-play", "/case-notes", "/listening"]);
  const r = placeLinks(ART, pages); assert.deepEqual(r.links.map((l) => l.url.slice(O.length)).sort(), ["/case-notes", "/referral-letter", "/role-play"]);
  assert.match(r.html, /A <a data-own-link href="https:\/\/ex\.com\/referral-letter">referral letter<\/a> must be short/); assert.match(r.html, /the <a data-own-link href="https:\/\/ex\.com\/role-play">speaking role play<\/a>/i);
  assert.match(r.html, /<li>Choose <a data-own-link href="https:\/\/ex\.com\/case-notes">case notes<\/a> that matter/, "the words already inside a source link are left alone"); assert.match(r.html, /<h1>Referral letter mistakes<\/h1>/); assert.match(r.html, /<p>Is the listening test hard\?<\/p>/);
  assert.equal(r.html.replace(/<a data-own-link[^>]*>|<\/a>/g, ""), ART.replace(/<\/a>/g, ""), "not one word of the article changed");
});
test("2 · TOO FEW SENTENCES FIT: the nearest pages are offered at the end of their own section; nothing fits: no link is forced", () => {
  const r = placeLinks(ART, [{ url: `${O}/a`, name: "Test early: how nurses book" }, { url: `${O}/b`, name: "Referral letter" }]); assert.equal(r.links.length, 2); assert.match(r.html, /Read next: <a data-own-link href="https:\/\/ex\.com\/a">/);
  assert.deepEqual(placeLinks(ART, [{ url: `${O}/z`, name: "Wedding cake prices" }]), { html: ART, links: [] }); assert.deepEqual(placeLinks(ART, []).links, []);
});
test("3 · EVERY PAGE IS OPENED FIRST: a 404, a redirect, a noindex page and a file are never linked", async () => {
  const srv = createServer((q, r) => { const html = (s, t, h = {}) => { r.writeHead(s, { "content-type": "text/html", ...h }); r.end(t); }; if (q.url === "/ok") return html(200, "<title>ok</title>"); if (q.url === "/no") return html(200, '<meta name="robots" content="noindex">'); if (q.url === "/x") return html(200, "x", { "x-robots-tag": "noindex" }); if (q.url === "/moved") return html(301, "", { location: "/ok" }); if (q.url === "/f.pdf") { r.writeHead(200, { "content-type": "application/pdf" }); return r.end("p"); } html(404, "no"); });
  await new Promise((d) => srv.listen(0, "127.0.0.1", d)); const b = `http://127.0.0.1:${srv.address().port}`;
  try { assert.deepEqual((await openNow(["/gone", "/ok", "/no", "/x", "/moved", "/f.pdf"].map((u) => ({ url: b + u, name: u })))).map((p) => p.name), ["/ok"]); } finally { srv.close(); }
  assert.equal(nearest([{ name: "wedding cake" }, { name: "referral letters" }], "a referral letter")[0].name, "referral letters"); assert.equal(pageName({ title: "Case notes | Ex" }), "Case notes");
});

const wp = (over = {}) => { const got = [], fetchImpl = async (u, i = {}) => { const p = new URL(u).pathname; got.push({ p, h: new Headers(i.headers), body: i.body }); if (/\/media$/.test(p) && over.media) return over.media(); const id = /\/media$/.test(p) ? 71 : /\/media\//.test(p) ? 71 : 90; return new Response(JSON.stringify({ id, link: "https://wp.example/p", status: "draft" }), { status: 201, headers: { "content-type": "application/json" } }); }; return { got, fetchImpl }; };
const target = { kind: "wordpress", site: "https://wp.example", user: "me", category: 5, sendAs: "draft" }, png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2]);
const draft = { readyAsDraft: true, kind: "blog", url: `${O}/blog/a`, title: "T", h1: "Referral letter mistakes", description: "What goes wrong.", html: `<html><head><title>T</title></head><body>${ART}</body></html>`, picture: { png, alt: "Cover: Referral letter mistakes", name: "referral.png" } };
test("4 · TO WORDPRESS AS A DRAFT: the cover first (its bytes and alt text), then the post with title, summary, category and that picture; links inside", async () => {
  const s = wp(), r = await publishDraft({ draft, target, key: "app password", fetchImpl: s.fetchImpl }); assert.equal(r.ok, true); assert.equal(r.live, null); assert.equal(r.picture, true);
  assert.deepEqual(s.got.map((g) => g.p), ["/wp-json/wp/v2/media", "/wp-json/wp/v2/media/71", "/wp-json/wp/v2/posts"]); assert.equal(s.got[0].h.get("content-type"), "image/png"); assert.ok(Buffer.from(s.got[0].body).equals(png)); assert.match(s.got[0].h.get("content-disposition"), /referral\.png/);
  assert.deepEqual(JSON.parse(s.got[1].body), { alt_text: "Cover: Referral letter mistakes" }); const post = JSON.parse(s.got[2].body); assert.deepEqual([post.status, post.title, post.excerpt, post.categories, post.featured_media], ["draft", "Referral letter mistakes", "What goes wrong.", [5], 71]);
});
test("4b · THE MARKUP GOES WITH IT: one line each, unreadable markup left out; a WordPress that takes the tags out gets the article alone, and it is said", async () => {
  const LD = '<script type="application/ld+json">\n[{"@type":"BlogPosting",\n\n"headline":"a </b> b"}]\n</script><script type="application/ld+json">{broken</script>', withLd = { ...draft, html: draft.html.replace("<head>", `<head>${LD}`) };
  const run = async (raw) => { const got = [], r = await publishDraft({ draft: { ...withLd, picture: null }, target, key: "k", fetchImpl: async (u, i) => { const b = JSON.parse(i.body); got.push({ p: new URL(u).pathname, b }); return new Response(JSON.stringify({ id: 90, content: { raw: raw(b.content) } }), { status: 201, headers: { "content-type": "application/json" } }); } }); return { r, got }; };
  const kept = await run((c) => c), sent = kept.got[0].b.content; assert.equal(kept.got.length, 1); assert.equal(kept.r.note, undefined); assert.equal((sent.match(/ld\+json/g) ?? []).length, 1); assert.match(sent, /<script type="application\/ld\+json">\[\{"@type":"BlogPosting","headline":"a \\u003c\/b> b"\}\]<\/script>$/);
  const stripped = await run((c) => c.replace(/<\/?script[^>]*>/g, "")); assert.equal(stripped.r.ok, true); assert.equal(stripped.got.length, 2); assert.equal(stripped.got[1].p, "/wp-json/wp/v2/posts/90"); assert.ok(!/BlogPosting/.test(stripped.got[1].b.content)); assert.match(stripped.r.note, /may not add markup/);
});
test("5 · A REFUSED PICTURE NEVER STOPS THE ARTICLE, and is said", async () => {
  const s = wp({ media: () => new Response("{\"code\":\"rest_cannot_create\"}", { status: 403 }) }), r = await publishDraft({ draft, target, key: "k", fetchImpl: s.fetchImpl }); assert.equal(r.ok, true); assert.match(r.picture, /did not take the cover/); assert.equal(JSON.parse(s.got.at(-1).body).featured_media, undefined);
});
test("6 · THE COVER: the headline and the name, a picture with alt text; no browser: no picture, never a broken one", async () => {
  assert.match(coverHtml({ title: "A & B <x>", brand: "Ex", color: "red;}" }), /<h1>A &amp; B &lt;x&gt;<\/h1>/); assert.ok(!coverHtml({ title: "A", brand: "Ex", color: "red;}" }).includes("red;}"));
  const c = await coverPicture({ title: "Referral letter mistakes", brand: "Ex", draw: async () => png }); assert.deepEqual([c.alt, c.name], ["Cover: Referral letter mistakes", "referral-letter-mistakes.png"]); assert.equal(await coverPicture({ title: "x", brand: "y", draw: async () => null }), null);
});
test("7 · THE CHOSEN TIME: before it nothing goes; at it the day's finished article goes once; a low one never goes by itself", async () => {
  assert.equal(timeHasCome("09:00", new Date(2026, 11, 20, 8, 59)), false); assert.equal(timeHasCome("09:00", new Date(2026, 11, 20, 9, 0)), true); assert.equal(timeHasCome(null), true); assert.ok(!TIME.test("25:00"));
  assert.equal(checkStep("articlesPerDay", { perDay: 1, at: "09:30" }), null); assert.match(checkStep("articlesPerDay", { perDay: 1, at: "9.30" }), /hours and minutes/);
  const day = new Date().toISOString().slice(0, 10), files = { [BLOG_FILE]: [{ url: "u1", h1: "One", day, article: { sections: [] }, facts: [], posts: [] }, { url: "u2", day, low: true, article: {}, facts: [] }] }, tried = [], said = [];
  const run = async (at) => { const a = articlesApp({ pread: (id, f, or) => files[f] ?? or ?? null, pwrite: (id, f, v) => { files[f] = v; }, products: () => [{ id: "p" }], read: () => ({ product: { name: "Ex" }, setup: { articlesPerDay: { perDay: 1, at } } }), conn: () => target, auto: () => true, mayPublish: (id) => { tried.push(id); return { why: "stand-in" }; }, hasWebsite: () => false, didIt: (id, l) => said.push(l), board: { running: () => false } }); await a.daily(); };
  const now = new Date(), hm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (now.getHours() < 23) { await run("23:59"); assert.equal(tried.length, 0, "it went before its time"); }
  await run(hm(now)); assert.equal(tried.length, 1); await run(hm(now)); assert.equal(tried.length, 1, "it went twice"); assert.equal(said.length, 1); assert.match(said[0], /"One" did not go out at .*stand-in/);
});
