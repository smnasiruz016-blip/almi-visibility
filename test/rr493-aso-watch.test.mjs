/** RR-493 · ASO-04 … ASO-10: competitors' changes, screenshots, chart place, downloads estimate, reviews, a listing for another country, console files. Stand-ins only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chartRows, appleReviews, changesOf, reviewWords, downloadsOf, localWords, consoleOf, asoWatch } from "../desktop/aso-watch.mjs";

const look = (id, o = {}) => ({ results: [{ trackId: id, trackName: `App ${id}`, description: "Learn fast every day", artistName: "D", primaryGenreName: "Education", averageUserRating: 4.5, userRatingCount: 1234, price: 0, currency: "USD", version: "1.0", currentVersionReleaseDate: "2026-12-01T00:00:00Z", screenshotUrls: [`https://x/${id}/a.png/320x480bb.jpg`, `https://x/${id}/b.png/320x480bb.jpg`], artworkUrl512: "https://x/i.png/512x512bb.jpg", ...o }] });
const rev = (n, stars, text) => ({ id: { label: String(n) }, "im:rating": { label: String(stars) }, title: { label: "t" }, content: { label: text }, updated: { label: "2026-12-10T01:00:00-07:00" }, author: { name: { label: "A" } }, "im:version": { label: "1.0" } });
function world({ json, ask = null, day = () => "2026-12-20" }) { const files = { aso: { current: "apple:1", apps: { "apple:1": { id: "1", store: "apple", country: "us", competitors: [{ id: "2" }], listing: { store: "apple", id: "1", title: "App 1", long: "Learn fast every day", category: "Education", ratings: 10 } } } } };
  const job = asoWatch({ d: {}, load: (i, j) => structuredClone(files[j] ?? {}), keep: (i, j, x) => { files[j] = structuredClone(x); }, buyer: () => ({ queued: async () => ({ ok: false, why: "off" }) }), getJson: async (u) => json(u), aiArgs: () => ({ key: ask ? "k" : null, ask, allowed: () => true, onUsage: () => {} }), today: day, now: () => Date.now(), pace: async () => {} }); return { job, app: () => files.aso.apps["apple:1"] }; }

test("1 · CHANGES: a new name is on the timeline with before and now; a resized picture is no change; the first reading changes nothing", async () => {
  let name = "App 2", size = "320x480bb", day = "2026-12-10"; const w = world({ json: (u) => { const id = /id=(\d+)/.exec(u)[1]; return look(id, id === "2" ? { trackName: name, screenshotUrls: [`https://x/2/a.png/${size}.jpg`] } : {}); }, day: () => day });
  assert.equal((await w.job.press.rivals("p", {})).ok, true); assert.equal(w.app().watch.timeline.length, 0); day = "2026-12-20"; size = "600x900bb"; await w.job.press.rivals("p", {}); assert.equal(w.app().watch.timeline.length, 0); name = "App 2: Exams"; await w.job.press.rivals("p", {});
  assert.deepEqual(w.app().watch.timeline.map((t) => [t.on, t.what, t.was, t.now]), [["2026-12-20", "name", "App 2", "App 2: Exams"]]); const s = w.job.sections("p"); assert.equal(s.filter((x) => x.pictures).length, 2); assert.match(s.find((x) => /estimate/.test(x.title)).read, /Apple publishes no downloads/); for (const x of s) assert.match(x.read, /2026-12-20/, x.title);
  assert.deepEqual(changesOf({ shots: ["https://x/a.png/1x1bb.jpg", "https://x/b.png/1x1bb.jpg"], description: "same", title: "a" }, { on: "d", shots: ["https://x/b.png/1x1bb.jpg", "https://x/c.png/1x1bb.jpg"], description: "same", title: "a" }).map((c) => c.now), ["2 pictures: 1 new, 1 removed"]);
});

test("2 · CHART: the place is the store's own; an app outside it is 'not among', never a number; each day is kept once", async () => {
  const feed = (ids) => ({ feed: { entry: ids.map((i) => ({ id: { attributes: { "im:id": i } }, "im:name": { label: `App ${i}` } })) } }); let ids = ["9", "1", "2"]; let day = "2026-12-19"; const w = world({ json: (u) => (assert.match(u, /genre=6017/), feed(ids)), day: () => day });
  assert.match((await w.job.press.charts("p", {})).line, /number 2/); await w.job.press.charts("p", {}); ids = ["9"]; day = "2026-12-20"; assert.match((await w.job.press.charts("p", {})).line, /not among the first 1/); assert.deepEqual(w.app().chart.history.map((h) => h.rank), [2, null]); assert.match((await w.job.press.charts("p", { category: "Nonsense" })).refused, /not an App Store category/); assert.equal(chartRows({ feed: {} }).length, 0);
});

test("3 · REVIEWS: good and bad by stars, new ones marked only after a first reading; a word bad reviews repeat leans to them", async () => {
  let list = [rev(1, 1, "It keeps crashing on start"), rev(2, 2, "crashing again"), rev(3, 1, "crashing crashing"), rev(4, 5, "Great lessons"), rev(5, 5, "Great app lessons"), rev(6, 4, "great lessons here")]; const w = world({ json: () => ({ feed: { entry: [{ "im:name": { label: "the app itself" } }, ...list] } }) });
  await w.job.press.mine("p"); assert.equal(w.app().mined.count, 6); assert.ok(w.app().mined.rows.every((r) => !r.fresh)); const x = w.app().mined.words.find((y) => y.word === "crashing"); assert.deepEqual([x.bad, x.good, x.lean], [3, 0, "bad reviews"]); list = [rev(7, 3, "ok"), ...list]; assert.match((await w.job.press.mine("p")).line, /1 new/); assert.equal(w.app().mined.rows.filter((r) => r.fresh).length, 1); assert.equal(appleReviews({}).length, 0); assert.equal(reviewWords([]).length, 0);
});

test("4 · DOWNLOADS: Google Play's own number is measured; Apple's is an estimate with its method; no ratings, no number", () => {
  assert.deepEqual([downloadsOf({ store: "play", installs: 10000 }).measured, downloadsOf({ store: "apple", ratings: 1234 }).low, downloadsOf({ store: "apple", ratings: 1234 }).high], [true, 49000, 120000]); assert.match(downloadsOf({ store: "apple", ratings: 5 }).how, /^Estimate/); assert.equal(downloadsOf({ store: "apple", ratings: 0 }), null);
});

test("5 · ANOTHER COUNTRY: the words come from the apps that rank there, the own name left out; the listing is written with them", async () => {
  const de = ["Deutsch Prüfung lernen", "Prüfung Training", "Sprache lernen schnell", "Wortschatz Prüfung", "Sprache Training", "Wortschatz lernen"].map((trackName, trackId) => ({ trackName, trackId })); let given = null;
  const ask = async (o) => (o.body.about ? { data: { searches: ["Prüfung lernen", "Wortschatz"] } } : (given = JSON.stringify(o), { data: { title: "Prüfung lernen", short: "Wortschatz und Training", long: "Learn fast every day. ".repeat(3), keywordField: "sprache,training", captions: [], whatsNew: "" } })); const w = world({ ask, json: (u) => (assert.match(u, /country=de&.*lang=de/), { results: de }) });
  const r = await w.job.press.local("p", { storeCountry: "de" }); assert.equal(r.ok, true, r.refused); assert.match(given, /Prüfung/i); assert.match(given, /German/); const l = w.app().local; assert.ok(l.words.some((x) => x.word === "prüfung" && x.apps === 3)); assert.ok(l.used.length >= 3); assert.deepEqual(localWords([{ title: "Mine Word" }, { title: "Mine Word" }], "Mine Word"), [{ word: "mine word", apps: 2 }]);
  assert.match((await w.job.press.local("p", { storeCountry: "zz" })).refused, /2 letters/);
});

test("6 · CONSOLE FILES: totals and rates from the store's own export; a file without dates is refused with the way to the right one", () => {
  const c = consoleOf("App Name,x\n\nDate,Impressions,Product Page Views,Total Downloads\n12/1/26,\"1,000\",200,50\n2026-12-02,1000,200,30\nTotal,2000,400,80\n"); assert.deepEqual([c.first, c.last, c.shown, c.views, c.downloads, c.viewRate, c.downloadRate], ["2026-12-01", "2026-12-02", 2000, 400, 80, 20, 20]); assert.match(consoleOf("a,b\n1,2").why, /App Store Connect/);
});
