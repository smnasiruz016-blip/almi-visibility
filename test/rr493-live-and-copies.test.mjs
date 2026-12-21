/**
 * RR-493 · a page is counted live only when its address opens (four pages of AlmiStudy were counted live and answered 404), and of pages that
 * say nearly the same one is for Google, the others stay for visitors. Local only: a small server on this machine, no outside address.
 */
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { accessFaults, siteHealth } from "../desktop/site-health.mjs";
import { openPages, isShut, shutLine } from "../desktop/live-open.mjs";
import { nearCopies } from "../desktop/page-evidence.mjs";
import { asPublishedGuarded, wrongIndexState } from "../desktop/publish.mjs";
import { THIN_MARK, COPY_MARK, asPublished } from "../src/page/one-builder.mjs";
import { citeCheck } from "../desktop/local-more.mjs";
import { hashtagsOf } from "../desktop/social-job.mjs";

const serve = async (answer, run) => { const asked = [], s = createServer((q, r) => { asked.push(`${q.method} ${q.url}`); const c = answer(q); if (!c) return q.socket.destroy(); r.writeHead(c); r.end(q.method === "HEAD" ? undefined : "x"); }); await new Promise((ok) => s.listen(0, "127.0.0.1", ok)); try { return await run(`http://127.0.0.1:${s.address().port}`, asked); } finally { s.closeAllConnections(); await new Promise((ok) => s.close(ok)); } };

test("1 · AN ADDRESS THAT ANSWERS 'NOT FOUND' IS NOT LIVE; one that opens is; no answer at all decides nothing", async () => {
  await serve((q) => (q.url === "/good" ? 200 : q.url === "/gone" ? 410 : q.url === "/odd" ? (q.method === "HEAD" ? 404 : 200) : q.url === "/down" ? null : q.url === "/busy" ? 503 : 404), async (o, asked) => {
    const seen = await openPages({ urls: ["/good", "/missing", "/gone", "/odd", "/down", "/busy", "/good"].map((p) => o + p) }), rec = (p) => ({ url: o + p, live: o + p, state: "LIVE" });
    assert.deepEqual(["/good", "/missing", "/gone", "/odd", "/down", "/busy"].map((p) => isShut(rec(p), seen)), [false, true, true, false, false, false]);
    assert.equal(seen[`${o}/down`].status, 0); assert.equal(asked.filter((a) => a.endsWith(" /good")).length, 1, "asked once, without downloading the page"); assert.ok(asked.includes("GET /odd"), "a server that answers HEAD wrongly is asked for the page");
  });
  assert.equal(isShut({ url: "https://x.example/new" }, {}), false, "never looked at yet: nothing is said"); assert.equal(isShut({ url: "https://x.example/new" }, null), false);
});

test("2 · THE CLIENT IS TOLD which pages do not open and what to do; nothing is said when all open", () => {
  assert.equal(shutLine([]), null); const l = shutLine(["https://x.example/university-in-canada"]); assert.match(l, /1 page is .*does not open.*\/university-in-canada.*It is not counted as live/); assert.match(shutLine(Array.from({ length: 9 }, (_, i) => `https://x.example/p${i}`)), /9 pages are .* and 3 more/);
  const main = readFileSync(new URL("../desktop/main.mjs", import.meta.url), "utf8"), count = /const cardCounts = [^\n]+/.exec(main)[0]; assert.match(count, /live = liveRecs\(id\)/); assert.equal(main.split("live: liveRecs(id).map((x) => x.url)").length - 1, 2, "the report counts the same pages"); assert.match(main, /await openLive\(id\)\.catch\(\(\) => null\); const live = liveRecs\(id\)/);
});

const own = (n) => Array.from({ length: 60 }, (_, i) => `${n}${i % 7} fact${i} of ${n}`).join(" "), shared = Array.from({ length: 120 }, (_, i) => `word${i}`).join(" ");
const page = (url, text, rank) => ({ url, rank, html: `<head><meta name="robots" content="noindex, nofollow"></head><main><p>${text}</p></main>` });
test("3 · OF NEAR-COPIES ONE IS FOR GOOGLE: the choice follows rank, then address, whatever the order of the list; different pages are left alone", () => {
  const A = page("https://x.example/dentists-from-iran", `${shared} dentists council one`, 2), B = page("https://x.example/doctors-from-iran", `${shared} doctors council two`, 0), C = page("https://x.example/other", own("alpha"), 99);
  for (const list of [[A, B, C], [C, B, A], [B, A, C]]) { const m = nearCopies(list); assert.deepEqual([...m.keys()], [A.url]); assert.equal(m.get(A.url).like, B.url); assert.ok(m.get(A.url).percent >= 75); }
  assert.equal(nearCopies([page("a", own("alpha")), page("b", own("beta"))]).size, 0); assert.equal(nearCopies([page("a", "short text"), page("b", "short text")]).size, 0, "too short to judge");
});

test("4 · THE NEAR-COPY GOES OUT FOR VISITORS ONLY, whatever its number of answers, and the mark itself is never on the page; its file on the site is put right", () => {
  const qa = (n) => Array.from({ length: n }, (_, i) => `<details data-need-id="q${i}"><summary>Question number ${i} about the test?</summary><p>Answer ${i}: the council answers within ${i + 2} weeks.</p></details>`).join(""), fee = '<details data-foldout><summary>Fee in Iran</summary><p>The fee is AUD 587. <span class="citation"><a href="https://body.example/fee">Body</a>, read 2026-12-01</span></p></details>';
  const full = `<head><meta name="robots" content="noindex, nofollow"></head><main>${qa(7)}${fee}</main>`, copy = full.replace("nofollow\">", `nofollow">${THIN_MARK}${COPY_MARK}`), thinOnly = full.replace("nofollow\">", `nofollow">${THIN_MARK}`), url = "https://x.example/p";
  assert.doesNotMatch(asPublishedGuarded(full, url), /noindex/); assert.doesNotMatch(asPublishedGuarded(thinOnly, url), /noindex/, "enough checked fee rows and answers: for Google again");
  const out = asPublishedGuarded(copy, url); assert.match(out, /content="noindex,follow"/); assert.doesNotMatch(out, /av-copy|av-thin/); assert.doesNotMatch(asPublished(copy, url), /av-copy/);
  assert.equal(wrongIndexState(asPublishedGuarded(full, url), { html: copy, url }), true, "indexed on the site now: written again"); assert.equal(wrongIndexState(out, { html: copy, url }), false);
});

test("5 · TWO SMALL FAULTS: a page that names the business without its town is the business's page; #shorts is a format, not a subject", () => {
  const p = { name: "Bettys Café Tea Rooms Harrogate", city: "Harrogate", street: "1 Parliament Street", postcode: "HG1 2QU", phone: "01423 814070" };
  assert.equal(citeCheck("<p>Bettys Café Tea Rooms, 1 Parliament Street, Harrogate HG1 2QU</p>", p).name, true); assert.equal(citeCheck("<p>Bettys Café Tea Rooms in York</p>", p).name, false, "another town's branch"); assert.equal(citeCheck("<p>Cafés in Harrogate</p>", p).name, false);
  const now = Date.parse("2026-12-20T12:00:00Z"), v = (id, ch) => ({ videoId: id, channelId: ch, title: "a #Shorts #oet #video", publishedAt: new Date(now - 864e5).toISOString(), views: 10 });
  assert.deepEqual(hashtagsOf([v("1", "a"), v("2", "b")], { now }).rows.map((r) => r.tag), ["#oet"]);
});

test("6 · EASY TO USE FOR EVERYONE (WEB-14): what has no name, headings out of order and blocked zoom are counted; a good page has no fault; a picture over http is named", () => {
  const good = '<html lang="en"><head><title>A</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><h1>A</h1><h2>B</h2><a href="/b">Book</a><a href="/c"><img src="c.png" alt="Cups"></a><button>Send</button><label>Name <input name="n"></label><label for="m">Mail</label><input id="m"><input type="hidden" name="t"><select aria-label="Town"></select></body></html>';
  assert.deepEqual(accessFaults(good), []); const bad = good.replace(">Book<", "><").replace(">Send<", "><svg></svg><").replace('<label for="m">Mail</label>', "").replace("<h2>B</h2>", "<h4>B</h4><iframe src=\"/m\"></iframe>").replace("initial-scale=1", "user-scalable=no");
  assert.deepEqual(accessFaults(bad), ["1 link with no words", "1 button with no words", "1 frame with no title", "1 form field with no label", "a heading jumps from level 1 to 4", "it stops people from zooming in"]);
  const U = "https://right.example/", r = siteHealth({ start: U, raw: [{ url: U, html: bad.replace("</body>", '<img src="http://old.example/a.png" alt="A"></body>'), links: [] }] }), by = (id) => r.issues.find((i) => i.id === id); assert.match(by("access").lines[0], /right\.example\/: 1 link/); assert.match(by("access").fix, /a person must try them/); assert.match(by("mixed").lines[0], /http:\/\/old\.example/);
  assert.equal(siteHealth({ start: U, raw: [{ url: U, html: good, links: [] }] }).issues.some((i) => /^(?:access|mixed)$/.test(i.id)), false);
});
