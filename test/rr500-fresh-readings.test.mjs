/**
 * RR-500 · EVERY CHECK IS A NEW READING (owner, 23 Dec 2026). Found on the owner's own data: 176 of 176 rank readings of 22 Dec were the answers bought the day
 * before, saved again with the new date. A real fall from 11 to 18 stayed "11" for up to 8 days, and no alert could see it.
 * A stand-in DataForSEO whose places really change; no network, no key, nothing bought.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { seoJobs } from "../desktop/seo-jobs.mjs";
import { worseOf } from "../desktop/watch.mjs";
import { rankDrops, rankTable, overTime, shareOfResults } from "../desktop/rank-track.mjs";
import { localHistory } from "../desktop/local-seo.mjs";

const DAY = 864e5, D0 = Date.parse("2026-12-20T10:00:00Z"), dayOf = (t) => new Date(t).toISOString().slice(0, 10), stamp = (t) => new Date(t).toISOString().slice(0, 19).replace("T", " ") + " +00:00";
/** the web as it really is: placeOn(day number) → the client's place; ready(task) → may it be collected now? */
function world({ placeOn = () => 11, ready = () => true, every = "day", capDay = 1 } = {}) {
  const files = {}, ledger = {}, tasks = new Map(), w = { now: D0, posts: 0, lives: 0 }, n = () => Math.round((w.now - D0) / DAY);
  const page = (rank) => ({ items: Array.from({ length: 30 }, (_, i) => ({ type: "organic", rank_group: i + 1, url: i + 1 === rank ? "https://right.example/a" : `https://other${i + 1}.example/` })) });
  const maps = (rank) => ({ items: Array.from({ length: 20 }, (_, i) => ({ type: "maps_search", rank_group: i + 1, title: i + 1 === rank ? "Right" : `Other ${i + 1}`, domain: i + 1 === rank ? "right.example" : null, phone: i + 1 === rank ? "+441" : null, address: "1 Road, Leeds" })) });
  const fetchImpl = async (u, i = {}) => {
    const path = String(u), j = (o) => new Response(JSON.stringify(o)), done = (result, cost = 0) => j({ status_code: 20000, tasks: [{ id: "x", status_code: 20000, cost, result }] });
    if (/nominatim/.test(path)) return j([{ lat: "53.8", lon: "-1.5" }]);
    if (/task_post/.test(path)) { const id = `t${++w.posts}`; tasks.set(id, { at: w.now, rank: placeOn(n()) }); return j({ status_code: 20000, tasks: [{ id, status_code: 20100, cost: 0.0006 }] }); }
    if (/task_get/.test(path)) { const t = tasks.get(path.split("/").pop()); return ready(t, w) ? done([{ datetime: stamp(t.at), ...page(t.rank) }]) : j({ status_code: 20000, tasks: [{ status_code: 40602 }] }); }
    w.lives++; return done([{ datetime: stamp(w.now), ...(/maps/.test(path) ? maps(placeOn(n())) : page(placeOn(n()))) }], 0.002);
  };
  const d = { pread: (id, f, x) => structuredClone(files[f] ?? x), pwrite: (id, f, x) => { files[f] = structuredClone(x); }, productOf: () => ({ name: "Right", site: "https://right.example", subject: "oet" }), sitePages: () => [], gscSite: () => null, phrases: () => [], asked: () => [],
    keys: { get: () => "", saved: () => false }, ai: { key: () => "", claudeKey: () => "", allowed: () => true, add() {} }, dfs: { ledger: () => ledger, save() {}, settings: () => ({ on: true, capDay, capMonth: 5 }), creds: { login: () => "standin", password: () => "standin" } }, dfsWait: { waitMs: 0, everyMs: 0 },
    engines: { read: () => ({ spent: [] }), write() {}, cap: () => 5 }, fetchImpl, askJson: async () => ({ data: {} }), now: () => w.now, pace: async () => {}, geoMs: 0, groupMs: 1, rankMs: 1 };
  return Object.assign(w, { files, ledger, J: seoJobs(d), points: (e = "Google") => (files["rank-history.json"]?.points ?? []).filter((p) => p.engine === e).map((p) => [p.on, p.rank]), check: () => w.J.press("p", "rank", "run", { keywords: "oet | gb", every }), read: (f) => files[f] ?? null });
}

test("1 · a fall is seen on the day it happens: the second day's check is a new reading, and the alert comes from it", async () => {
  const w = world({ placeOn: (n) => (n < 1 ? 11 : 18) }); await w.check(); w.now += DAY; await w.check();
  assert.deepEqual(w.points(), [["2026-12-20", 11], ["2026-12-21", 18]]);
  assert.equal(worseOf({ read: w.read }).filter((x) => x.source === "rank").length, 1, "the fall is an alert"); assert.equal(w.posts, 4, "one purchase a word, an engine and a day");
});
test("2 · the same day costs nothing twice, and no day is written that was not read", async () => {
  const w = world(); await w.check(); await w.check(); await w.check(); assert.equal(w.posts, 2); assert.equal(w.points().length, 1);
});
test("3 · the weekly round is a new reading too: seven days later the old answer is not used again", async () => {
  const w = world({ every: "week", placeOn: (n) => (n < 7 ? 4 : 12) }); await w.check(); w.now += 7 * DAY; await w.J.due("p"); assert.deepEqual(w.points(), [["2026-12-20", 4], ["2026-12-27", 12]]);
});
test("4 · an answer collected a day late keeps ITS day; today's place is asked for as well", async () => {
  const w = world({ placeOn: (n) => (n < 1 ? 11 : 18), ready: (t, x) => x.now - t.at >= DAY || x.now >= D0 + DAY }); const first = await w.check(); assert.equal(first.ok, false); assert.deepEqual(w.points(), []);
  w.now += DAY; const second = await w.check(); assert.deepEqual(w.points(), [["2026-12-20", 11], ["2026-12-21", 18]]); assert.match(second.line, /2 from an earlier check came in and are kept with their own date/);
});
test("5 · when the cap stops today's purchase, nothing is written for today", async () => {
  const w = world(); await w.check(); w.now += DAY; w.ledger.spent.push({ on: new Date(w.now).toISOString(), cost: 0.9999, job: "x" }); const r = await w.check(); assert.equal(r.ok, false); assert.match(r.refused, /cap/); assert.deepEqual(w.points(), [["2026-12-20", 11]]);
});
test("6 · the map places of a city: a new reading each day, on a phone too", async () => {
  const w = world({ placeOn: (n) => (n < 1 ? 2 : 9) }), press = () => w.J.press("p", "local", "rank", { name: "Right", street: "1 Road", city: "Leeds", postcode: "LS1", country: "gb", phone: "+441", website: "https://right.example", keywords: "oet course", cities: "Leeds", device: "mobile" });
  await press(); w.now += DAY; await press(); const rows = w.files["seo-local.json"].ranks; assert.deepEqual(rows.map((r) => [r.on, r.organic]), [["2026-12-20", 2], ["2026-12-21", 9]]); assert.deepEqual(rows.map((r) => dayOf(Date.parse(r.read))), rows.map((r) => r.on));
});
test("7 · copies saved before this fix are not readings: not drawn, not counted, not compared; a real change always stands", () => {
  const pt = (on, rank, more = {}) => ({ key: "a|gb", keyword: "a", country: "gb", engine: "Google", on, rank, url: rank ? "https://right.example/a" : null, above: ["x.example"], first: ["x.example", "right.example"], source: "s", ...more });
  /* read on the 14th (3rd place); copied on the 15th and 16th; truly read on the 22nd (12th); copied on the 23rd */
  const h = { points: [pt("2026-12-14", 3), pt("2026-12-15", 3), pt("2026-12-16", 3), pt("2026-12-22", 12), pt("2026-12-23", 12)] };
  assert.deepEqual(rankDrops(h).map((r) => [r.was, r.rank, r.on]), [[3, 12, "2026-12-22"]], "the copy of the 23rd hid the fall"); const t = rankTable(h)[0]; assert.deepEqual([t.on, t.change], ["2026-12-22", -9]);
  assert.equal(overTime(h).chart.series[0].points.length, 2); assert.equal(shareOfResults(h, ["right.example"]).on, "2026-12-22"); assert.equal(h.points.length, 5, "the file keeps everything");
  /* the same place read again after more than 7 days, or read by the new code, is a reading */
  assert.equal(overTime({ points: [pt("2026-12-01", 3), pt("2026-12-10", 3)] }).chart.series[0].points.length, 2); assert.equal(overTime({ points: [pt("2026-12-24", 3, { read: "2026-12-24T01:00:00Z" }), pt("2026-12-25", 3, { read: "2026-12-25T01:00:00Z" })] }).chart.series[0].points.length, 2);
  const sc = (on) => pt(on, 5.1, { engine: "Google (Search Console average)" }); assert.equal(overTime({ points: [sc("2026-12-20"), sc("2026-12-21")] }).chart.series[0].points.length, 2);
  const lr = (on, rank) => ({ city: "Leeds", keyword: "a", device: "desktop", rank, organic: null, top: ["x"], on }), lh = localHistory([lr("2026-12-14", 2), lr("2026-12-15", 2), lr("2026-12-22", 7), lr("2026-12-23", 7)])[0]; assert.deepEqual([lh.on, lh.rank, lh.before], ["2026-12-22", 7, { rank: 2, on: "2026-12-14" }]);
});
test("8 · a list that may be reused for a week says the day it was really read", async () => {
  const w = world(); const item = { keyword: "oet", keyword_info: { search_volume: 90, monthly_searches: [] }, keyword_properties: {}, search_intent_info: {} }; w.ledger.jobCache = {};
  const f = (await import("../desktop/dfs-call.mjs")).dfsBuyer({ job: "words", ledger: w.ledger, creds: { login: () => "a", password: () => "b" }, settings: { on: true, capDay: 1, capMonth: 5 }, now: () => new Date(w.now).toISOString(), fetchImpl: async () => new Response(JSON.stringify({ status_code: 20000, tasks: [{ status_code: 20000, cost: 0.01, result: [{ items: [item] }] }] })) });
  assert.equal((await f.live("/l", { k: 1 }, { worst: 0.02, what: "w" })).on.slice(0, 10), "2026-12-20"); w.now += 3 * DAY; const again = await f.live("/l", { k: 1 }, { worst: 0.02, what: "w" }); assert.deepEqual([again.fromKept, again.on.slice(0, 10), f.readOn], [true, "2026-12-20", "2026-12-20"]);
});
