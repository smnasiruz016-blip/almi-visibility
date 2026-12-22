/** RR-493 · BL-03/05/06/07/08/10 and the alerts (RNK-04, WEB-15, REP-05). Local stand-ins only: no page is opened, no data bought. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { linksTo, namedIn, nearestPage, deadPages, subjectShare, linksMore } from "../desktop/links-more.mjs";
import { worseOf } from "../desktop/watch.mjs";
import { findIssues, issuesMerge } from "../desktop/issues.mjs";
import { stateOf } from "../desktop/links-autopilot.mjs";

const PAGES = { "https://blog.example/old": '<p>Right Shop is a good place for coffee cups. Nice.</p><a href="https://other.example/">x</a>', "https://linked.example/a": '<p>We like Right Shop and its coffee.</p><a href=\'https://www.right.example/p\'>it</a>', "https://gone.example/b": "<p>Nothing about them now</p>", "https://asked.example/page": '<a href="https://right.example/guide">guide</a>', "https://lost.example/x": "<p>text</p>", "https://alive.example/ok": "<p>opens</p>" };
const item = (url_to, domain_from, o = {}) => ({ url_to, domain_from, url_from: `https://${domain_from}/p`, is_broken: true, url_to_status_code: 404, domain_from_rank: 10, anchor: "cup sizes guide", ...o });
function world({ refuse = null } = {}) {
  const files = { backlinks: { check: { on: "2026-12-20", lost: [{ from: "https://lost.example/x" }, { from: "https://closed.example/z" }], all: [{ domain: "cups.example", from: "https://cups.example/coffee-cups", title: "Coffee cups compared", anchor: "cups", rank: 20 }, { domain: "cars.example", from: "https://cars.example/a", title: "Fast cars", anchor: "here", rank: 60 }] } } }; let st = stateOf({ ideas: [{ domain: "asked.example", page: "https://asked.example/page", state: "drafted", on: "2026-12-01", draft: { on: "2026-12-02" } }] }); const asked = [];
  const live = async (path, task) => { asked.push([path, task]); if (refuse) return { ok: false, why: refuse, off: true }; if (/content_analysis/.test(path)) return { ok: true, result: [{ items: [...["https://blog.example/old", "https://linked.example/a", "https://gone.example/b", "https://shut.example/q"].map((url) => ({ url, content_info: { date_published: "2026-11-02 10:00:00 +00:00" } })), { url: "https://www.right.example/self" }] }] }; if (/summary/.test(path)) return { ok: true, result: [{ rank: task.target === "right.example" ? 12 : 40, referring_domains: 3, backlinks: 9 }] }; return { ok: true, result: [{ items: [item("https://rival.example/cup-sizes", "a.example"), item("https://rival.example/cup-sizes", "b.example"), item("https://alive.example/ok", "c.example"), item("https://rival.example/spam", "s.example", { backlink_spam_score: 90 }), item("https://rival.example/fine", "d.example", { is_broken: false })] }] }; };
  const job = linksMore({ d: { productOf: () => ({ name: "Right Shop", site: "https://www.right.example/", what: "Coffee cups shop" /* RR-496 BL-06: what the business is */ }), scan: () => ({ pages: [{ url: "https://right.example/guide", title: "Guide to cup sizes", description: "coffee cups" }, { url: "https://right.example/about", title: "About" }] }) }, load: (i, j) => structuredClone(files[j] ?? {}), keep: (i, j, x) => { files[j] = structuredClone(x); }, buyer: () => ({ live }), getHtml: async (u) => PAGES[u] ?? null, today: () => "2026-12-20", now: () => Date.now(), pace: async () => {}, readyOf: (label, text, source) => ({ label, text, source }), readIdeas: () => st, saveIdeas: (i, s) => { st = s; } });
  return { job, files, asked, st: () => st };
}

test("1 · READING A PAGE: a link to the site is seen in any quotes and on any subdomain, not a look-alike; a closed page is unknown; the name is a whole word", () => {
  assert.equal(linksTo('<a class=x href="https://shop.right.example/a">', "right.example"), true); assert.equal(linksTo('<a href="https://notright.example/">', "right.example"), false); assert.equal(linksTo('<a href="/right.example">', "right.example"), false); assert.equal(linksTo(null, "right.example"), null);
  assert.equal(namedIn("One. Right Shop is open. Two.", "Right Shop"), "Right Shop is open."); assert.equal(namedIn("The Brights Shopping", "Right Shop"), null);
});

test("2 · DEAD PAGES: one row per dead page, spam and working links left out; a page that opens again is dropped; the client's page must share the subject", async () => {
  assert.deepEqual(deadPages([{ items: [item("u1", "a"), item("u1", "a"), item("u1", "b"), item("u2", "c", { backlink_spam_score: 70 })] }]).map((x) => [x.url, x.from.length]), [["u1", 2]]);
  assert.equal(nearestPage("https://r.example/fast-cars", ["cars"], [{ url: "https://x.example/cups", title: "Cups" }]), null);
  const w = world(), r = await w.job.press.broken("p", { competitors: "rival.example" }); assert.equal(r.ok, true, r.refused); const b = w.files.backlinks.broken.rows; assert.deepEqual(b.map((x) => [x.url, x.from.length, x.mine?.url]), [["https://rival.example/cup-sizes", 2, "https://right.example/guide"]]); assert.deepEqual(w.asked[0][1].filters, [["is_broken", "=", true]]);
  const s = w.job.sections("p").find((x) => /Dead pages/.test(x.title)); assert.match(s.ready[0].text, /I work for Right Shop/); assert.match((await world({ refuse: "cap reached" }).job.press.broken("p", { competitors: "rival.example" })).refused, /cap reached/);
});

test("3 · MENTIONS: only a page that was opened, names the brand and has no link is listed; the others are counted", async () => {
  const w = world(), r = await w.job.press.mentions("p"); assert.equal(r.ok, true); const m = w.files.backlinks.mentions; assert.deepEqual(m.rows.map((x) => [x.domain, x.said, x.on]), [["blog.example", "Right Shop is a good place for coffee cups.", "2026-11-02"]]); assert.deepEqual(m.skipped, { linked: 1, unnamed: 1, closed: 1, other: 0 });
});

test("4 · LINKS OPENED: gone, there, or not readable; a site written to becomes live only when its page links; sent and replied are the client's word", async () => {
  const w = world(); assert.equal((await w.job.press.said("p", { domain: "https://asked.example/", state: "Sent" })).ok, true); assert.match((await w.job.press.said("p", { domain: "asked.example", state: "live" })).refused, /read from the page/);
  await w.job.press.live("p"); assert.deepEqual(w.files.backlinks.looked.rows.map((x) => x.now), ["the link is gone", "could not be read", "it links to you"]); assert.equal(w.st().ideas[0].state, "live"); assert.match(w.job.sections("p").find((x) => /wrote to/.test(x.title)).title, /1 sent, 1 replied, 1 link/);
});

test("5 · SITE RANK is explained, dated and compared; links about the subject are our own count, said so", async () => {
  const w = world(), r = await w.job.press.authority("p", { competitors: "rival.example" }); assert.equal(r.ok, true); const s = w.job.sections("p"), a = s.find((x) => /Site rank/.test(x.title)); assert.match(a.read, /not Google's.*2026-12-20/s); assert.deepEqual(a.table.rows.map((x) => x[1]), [12, 40]);
  assert.deepEqual(subjectShare([{ domain: "a", from: "https://a/coffee-cups", title: "Coffee cups" }, { domain: "b", from: "https://b/x", title: "Cars" }], "coffee cups shop").rows.map((x) => [x.domain, x.about]), [["a", true], ["b", false]]); assert.match(s.find((x) => /about your subject/.test(x.title)).read, /estimate/);
});

test("6 · ALERTS: each thing that got worse is said once and closes by itself; better, small or unlike measurements say nothing", () => {
  const pt = (keyword, on, rank) => ({ key: keyword, keyword, country: "us", engine: "Google", on, rank }), rows = (n, yes, engine = "claude") => Array.from({ length: n }, (_, i) => ({ engine, question: `q${i}`, mentioned: i < yes, cited: false, answer: "x" })), page = (t) => ({ title: t, description: null, h1: null, mark: null, words: null });
  const scan = (on, pages, issues = []) => ({ on, complete: true, pages, issues });
  const files = { "rank-history.json": { points: [pt("cups", "2026-12-01", 3), pt("cups", "2026-12-08", 12), pt("mugs", "2026-12-01", 5), pt("mugs", "2026-12-08", 7)] }, "seo-backlinks.json": { looked: { rows: [{ page: "https://lost.example/x", now: "the link is gone" }, { page: "https://b.example/", now: "could not be read" }] } }, "seo-aiv.json": { runs: [{ on: "a", rows: rows(12, 10) }, { on: "b", rows: rows(12, 3) }] }, "site-scans.json": [scan("2026-12-01", { "https://r/a": page("A"), "https://r/b": page("B") }), scan("2026-12-08", { "https://r/a": page("A") })] };
  const w = worseOf({ read: (f) => files[f] ?? null }); assert.deepEqual(w.map((x) => x.source), ["rank", "links", "AI", "site"]); assert.deepEqual(w[0].sample, ["cups (us): 3 → 12"]); assert.match(w[1].what, /^1 link to your site is gone/); assert.match(w[2].what, /25%.*83%/);
  const list = issuesMerge([], findIssues({ worse: w }), "2026-12-08"); assert.equal(list.length, 4); assert.equal(issuesMerge(list, findIssues({ worse: [] }), "2026-12-15").every((x) => x.fixed === "2026-12-15"), true);
  files["seo-aiv.json"].runs[1] = { on: "b", rows: rows(12, 0, "gemini") }; files["rank-history.json"].points[1].rank = 2; files["seo-backlinks.json"] = null; files["site-scans.json"].pop(); assert.deepEqual(worseOf({ read: (f) => files[f] ?? null }), []);
});
