/** RR-493 · YT-05/06/07/08/10/11/12: best time, daily ideas, chapters, the channel check, the test page, one line on many videos, where viewers leave. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { bestTimes, cuesOf, chapterStarts, chapterFaults, dropPoints, retentionRows, channelHealth, tubeMore } from "../desktop/tube-more.mjs";
import { videoIdOf } from "../desktop/tube-job.mjs";

const NOW = Date.parse("2026-12-20T12:00:00Z"), post = (day, hour, value) => ({ at: `2026-11-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:10:00Z`, value });

test("1 · THE BEST TIME rests on at least 12 posts and 3 in a slot, says how many, and is counted in the client's clock", () => {
  const p = [...[2, 9, 16, 23].map((d) => post(d, 17, 900)), ...[3, 10, 17, 24].map((d) => post(d, 9, 300)), ...[5, 12, 19, 26].map((d) => post(d, 9, 200))]; const b = bestTimes(p); assert.equal(b.of, 12); assert.equal(b.best, "Monday, 16:00 to 20:00"); assert.equal(bestTimes(p, { zone: "Asia/Karachi" }).best, "Monday, 20:00 to 24:00");
  assert.match(bestTimes(p.slice(0, 11)).why, /Only 11 posts/); assert.match(bestTimes(p.map((x) => ({ ...x, at: "2026-11-02T17:00:00Z" }))).why, /same time/); assert.ok(!bestTimes([...p, post(6, 3, 99999)]).slots.some((s) => s.k.startsWith("Friday")), "one lucky post is no slot");
});

const VTT = (n, gap = 12) => `WEBVTT\n\n${Array.from({ length: n }, (_, i) => { const t = (s) => `00:${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}.000`; return `${t(i * gap)} --> ${t(i * gap + gap - 2)}\nline ${i} says something new`; }).join("\n\n")}`;
test("2 · CHAPTERS keep YouTube's rules: first 00:00, at least 3, each 10 s or longer; captions, SRT or a copied transcript; too short is refused", () => {
  const c = cuesOf(VTT(40)), at = chapterStarts(c); assert.ok(at.length >= 3 && at[0].start === 0); for (let i = 1; i < at.length; i++) assert.ok(at[i].start - at[i - 1].start >= 10); assert.deepEqual(cuesOf("0:00 hello there\nmore words\n1:05 next\n1:02:03 last"), [{ start: 0, text: "hello there more words" }, { start: 65, text: "next" }, { start: 3723, text: "last" }]); assert.equal(chapterStarts(cuesOf(VTT(2))), null);
  assert.deepEqual(chapterFaults("00:00 A\n01:00 B\n02:00 C"), []); assert.deepEqual(chapterFaults("00:05 A\n01:00 B").length, 2); assert.match(chapterFaults("00:00 A\n00:04 B\n01:00 C")[0], /"A" is shorter/);
});

test("3 · WHERE VIEWERS LEAVE: the sharp falls with their time, not the slow one; the Studio file is read; a file of something else is not", () => {
  const pts = Array.from({ length: 101 }, (_, i) => ({ at: i / 100, watching: 1 - i * 0.003 - (i >= 40 ? 0.15 : 0) - (i >= 70 ? 0.1 : 0) })), d = dropPoints(pts, { seconds: 600 }); assert.deepEqual(d.rows.map((r) => r.at), ["03:54", "06:54"]); assert.deepEqual(d.rows.map((r) => r.lost), [15, 10]); assert.deepEqual(dropPoints(Array.from({ length: 50 }, (_, i) => ({ at: i / 50, watching: 1 - i / 100 }))).rows, []); assert.equal(dropPoints(pts.slice(0, 5)), null);
  const r = retentionRows(`Video position (%),Absolute audience retention (%)\n${pts.map((p) => `${Math.round(p.at * 100)},${p.watching * 100}`).join("\n")}`); assert.ok(Math.abs(r.points[50].watching - pts[50].watching) < 1e-9); assert.equal(retentionRows("Country,Views\nDE,4"), null);
});

const vid = (i, o = {}) => ({ videoId: `abcdefghij${i}`, title: `How to do thing ${i}`, description: "00:00 Start\nAll of it", tags: ["a"], publishedAt: new Date(NOW - (i * 3 + 1) * 864e5).toISOString(), views: 100, durationSec: 600, ...o });
test("4 · THE CHANNEL CHECK names each fault with its videos; a healthy channel has none", () => {
  assert.deepEqual(channelHealth([vid(1), vid(2), vid(3)], { now: NOW }).rows, []); const h = channelHealth([vid(1, { description: "" }), vid(2, { title: "How to do thing 3" }), vid(3, { tags: [] }), vid(4, { title: "x".repeat(80) })], { now: NOW + 60 * 864e5 }), w = h.rows.map((r) => r.what); for (const x of ["No description", "The same title more than once", "No tags", "Title cut off on a phone"]) assert.ok(w.includes(x), x); assert.ok(w.some((x) => /^No new video for 6\d days/.test(x)));
});

function world({ videos = [vid(1), vid(2, { description: "Join at https://right.example" })], own = "UC1", apply = null, ideas = [] } = {}) { const files = {}; let day = "2026-12-20"; const yt = { own: () => (own ? { channelId: own } : null), latest: async () => ({ channel: { found: true, title: "Right", channelId: "UC1" }, videos }), video: async (v) => ({ videoId: v, title: "T" }) }, load = (i, n) => structuredClone(files[n] ?? {}), keep = (i, n, x) => { files[n] = structuredClone(x); }; const m = tubeMore({ load, keep, read: async (f) => ({ v: await f(yt) }), ideas: async () => { keep("p", "tube", { ...load("p", "tube"), ideas: { rows: ideas } }); return { ok: true }; }, today: () => day, now: () => NOW, d: { youtube: () => yt, zone: "UTC", applyYouTube: apply }, aiArgs: () => ({ key: null }), videoIdOf }); return { m, files, set: (d) => { day = d; } }; }

test("5 · ONE LINE ON MANY VIDEOS: shown first, nothing sent; then only on the client's own confirmed channel; a video that has it is left alone", async () => {
  const sent = []; const apply = async (id, v) => { sent.push(v); return { ok: true, rows: v.items.map((i) => ({ videoId: i.videoId, ok: true })) }; }; let w = world({ apply }); assert.match((await w.m.press.bulksend("p")).refused, /first/); await w.m.press.bulk("p", { line: "Join at https://right.example" }); assert.equal(sent.length, 0); assert.deepEqual(w.files.tube.bulk.rows.map((r) => r.videoId), ["abcdefghij1"]); assert.match((await w.m.press.bulksend("p")).line, /^1 of 1/); assert.deepEqual(sent[0], { confirm: true, items: [{ videoId: "abcdefghij1", add: "Join at https://right.example" }] }); assert.match((await w.m.press.bulksend("p")).refused, /first/);
  w = world({ apply, own: "UCother" }); await w.m.press.bulk("p", { channel: "@right", line: "New line" }); assert.match((await w.m.press.bulksend("p")).refused, /Only your own channel/); assert.equal(sent.length, 1); w = world({ apply }); await w.m.press.bulk("p", { line: "New line" }); w.set("2026-12-21"); assert.match((await w.m.press.bulksend("p")).refused, /another day/);
});

test("6 · FIVE IDEAS A DAY, none twice, by itself only when on; the test page is the video's own page in YouTube Studio", async () => {
  const ideas = Array.from({ length: 12 }, (_, i) => ({ text: `idea ${i}`, day: 100 - i, rising: i === 11, hard: 10, channels: i === 5 ? 1 : 3 })), w = world({ ideas }); assert.match((await w.m.press.fresh("p")).refused, /subject/); w.files.tube = { seed: "bread" }; assert.equal(await w.m.due("p"), null); await w.m.press.daily("p"); const a = w.files.tube.fresh.rows.map((r) => r.text); assert.equal(a.length, 5); assert.ok(a.includes("idea 11")); assert.ok(!a.includes("idea 5"), "one channel's own phrase"); assert.equal(await w.m.due("p"), null, "once a day"); w.set("2026-12-21"); await w.m.due("p"); assert.ok(w.files.tube.fresh.rows.every((r) => !a.includes(r.text)));
  await w.m.press.compare("p", { video: "https://youtu.be/abcdefghijk" }); assert.equal(w.files.tube.compare.link, "https://studio.youtube.com/video/abcdefghijk/edit"); await w.m.press.chapters("p", { captions: VTT(40) }); assert.match(w.files.tube.chapters.text, /^00:00 Line 0 says/); for (const s of w.m.sections(w.files.tube)) assert.ok(s.read, s.title);
});

test("7 · THE BUTTONS: the best time from the channel's own posts, its faults, and where viewers leave; without the owner's numbers it says how to get them", async () => {
  const at = (d, h) => new Date(Date.parse("2026-11-02T00:00:00Z") + d * 864e5 + h * 36e5).toISOString(), videos = [0, 7, 14, 21].flatMap((d, i) => [vid(1, { videoId: `aaaaaaaaaa${i}`, publishedAt: at(d, 17), views: 900 }), vid(1, { videoId: `bbbbbbbbbb${i}`, publishedAt: at(d + 1, 9), views: 200 }), vid(1, { videoId: `cccccccccc${i}`, publishedAt: at(d + 3, 9), views: 100 })]), w = world({ videos });
  assert.match((await w.m.press.best("p", {})).line, /^Best so far: Monday, 16:00 to 20:00/); assert.match((await w.m.press.health("p", {})).line, /^\d+ things to fix on Right, from its last 12 videos/); assert.ok(w.files.tube.health.rows.some((r) => /same title/.test(r.what))); assert.match((await world({ videos: [] }).m.press.health("p", {})).refused, /no public video/);
  assert.match((await w.m.press.drop("p", {})).refused, /Sign in to YouTube/); assert.match((await w.m.press.drop("p", { retention: "a,b\n1,2" })).refused, /position column/); const csv = `Video position (%),Absolute audience retention (%)\n${Array.from({ length: 21 }, (_, i) => `${i * 5},${i < 8 ? 100 - i : 60 - i}`).join("\n")}`; assert.match((await w.m.press.drop("p", { retention: csv })).line, /^1 video read, 1 places where many leave/); assert.equal(w.files.tube.drop.rows[0].rows[0].at, "35% of the video");
});
