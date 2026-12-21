/**
 * RR-493 · YT-01 (ideas with competition; no made-up search volume), YT-02 (a draft's score, and a better version that really scores higher),
 * YT-03 (thumbnails drawn and checked), YT-04 (videos far above a channel's usual), YT-09 (places kept by day). Local only: made-up videos and keys.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { tubeIdeas, scoreDraft, betterDraft, placeOf, outliers, videoIdOf, tubeJob, spokenIn, TUBE } from "../desktop/tube-job.mjs";

const NOW = Date.parse("2026-12-20T00:00:00Z"), ago = (d) => new Date(NOW - d * 864e5).toISOString();
const SUBJECT = ["sourdough starter", "sourdough bread recipe", "sourdough scoring", "sourdough discard", "sourdough hydration", "sourdough shaping", "sourdough oven temperature", "sourdough crumb", "sourdough pizza", "sourdough rolls"];
const VIDS = Array.from({ length: 100 }, (_, i) => ({ videoId: `vid${String(i).padStart(8, "0")}`, title: `How to make ${SUBJECT[i % 10]} ${["for beginners", "at home", "step by step", "without a mixer", "in one day"][i % 5]} | Baker ${i % 12}`, tags: [SUBJECT[i % 10], `${SUBJECT[(i + 3) % 10]} tips`, "bread", `best ${SUBJECT[(i + 1) % 10]}`], channelId: `UC${i % 12}`, channelTitle: `Baker ${i % 12}`, views: 1000 * (i + 1), publishedAt: ago(i % 4 === 0 ? 20 : 400) }));

test("1 · IDEAS: fifty or more from the titles and tags, each with its videos, views a day, how hard; never a channel's name; no volume that YouTube does not give", () => {
  const r = tubeIdeas(VIDS, "sourdough", { now: NOW }); assert.ok(r.length >= 50, `${r.length} ideas`); assert.ok(r.length <= TUBE.ideas);
  assert.ok(r.every((x) => /sourdough/.test(x.text) && x.videos >= 1 && x.hard >= 0 && x.hard <= 100 && Number.isInteger(x.day))); assert.ok(r.some((x) => x.question)); assert.ok(r.some((x) => x.rising));
  assert.ok(!r.some((x) => /baker/.test(x.text))); assert.ok(!r.some((x) => "volume" in x || "searches" in x));
  const one = r.find((x) => x.text === "sourdough starter" || x.text.includes("sourdough starter")), hand = VIDS.filter((v) => `${v.title} . ${v.tags.join(" . ")}`.toLowerCase().includes(one.text)); assert.equal(one.videos, hand.length, "counted on the videos themselves");
});

test("1b · LANGUAGE: a video in another language gives no idea (its language field, its letters, or no English small words); another country keeps its own", () => {
  const odd = [{ ...VIDS[0], videoId: "kk000000001", title: "sourdough нанын үйде пісіру", tags: ["sourdough нан"], language: null }, { ...VIDS[0], videoId: "uz000000001", title: "sourdough noni tayyorlash sirlari", tags: ["sourdough noni sirlari"], language: "uz" }, { ...VIDS[0], videoId: "uz000000002", title: "sourdough noni uyda oson pishiramiz", description: "Bugun biz uyda yumshoq va mazali non pishirishni bosqichma bosqich organamiz dostlar", tags: ["sourdough noni uyda"], language: null }];
  const r = tubeIdeas([...VIDS, ...odd], "sourdough", { now: NOW, language: "en" }); assert.ok(r.length >= 50); assert.ok(!r.some((x) => /noni|нан/.test(x.text)), JSON.stringify(r.filter((x) => /noni|нан/.test(x.text))));
  assert.equal(spokenIn({ title: "Sauerteig Brot backen", language: "de" }, "de"), true); assert.equal(spokenIn({ title: "Как испечь хлеб" }, "ru"), true); assert.equal(spokenIn({ title: "Как испечь хлеб" }, "de"), false);
});

const BAD = { word: "sourdough starter", title: "MY NEW VIDEO!!! YOU MUST WATCH THIS", description: "Hi. https://bakery.example/starter", tags: "bread", notes: "" };
const GOOD = { titles: ["Sourdough starter: how to make it at home", "Sourdough starter in 5 days, guaranteed", "How a sourdough starter works at home"], description: `Make a sourdough starter at home and know when it is ready.\n${"This video shows how a starter is fed, how it should smell, when it has risen enough and what to do when nothing happens at all in the jar. ".repeat(4)}`, tags: ["sourdough starter", "how to make a sourdough starter", "feed a starter", "bread at home", "starter for beginners"], hashtags: ["sourdough", "viral", "bread"] };
const ask = (data) => async () => ({ data, usage: { input: 10, output: 10, model: "m" } });
test("2 · THE SCORE is countable and its fixes raise it; the better version keeps the draft's links and refuses a number or promise the draft does not hold", async () => {
  const s = scoreDraft(BAD); assert.ok(s.score < 30, String(s.score)); assert.equal(s.checks.reduce((t, c) => t + c.worth, 0), 100); assert.ok(s.checks.filter((c) => !c.ok).every((c) => c.fix));
  assert.ok(scoreDraft({ ...BAD, title: "Sourdough starter: how to make it at home" }).score >= s.score + 40, "each fix counts");
  const r = await betterDraft(BAD, { ask: ask(GOOD), key: "k" }); assert.equal(r.ok, true, r.why); assert.ok(r.best.score > r.before + 40); assert.equal(r.best.score, scoreDraft({ ...r.best, word: BAD.word }).score, "the score shown is the score of what is shown");
  assert.match(r.best.description, /https:\/\/bakery\.example\/starter/); assert.ok(!/#viral/.test(r.best.description)); assert.deepEqual(r.refused.map((x) => x.why), ["it says 5, which your draft does not"]); assert.ok(r.titles.every((t) => !/guarantee/.test(t.title)));
  const worse = await betterDraft({ ...BAD, ...r.best }, { ask: ask({ titles: ["x"], description: "y", tags: [], hashtags: [] }), key: "k" }); assert.equal(worse.ok, false); assert.match(worse.why, /your draft stays/);
});

test("3 · PLACES AND OUTLIERS: the first video of the channel in YouTube's own order; three times the usual views a day, and nothing when too few videos are known", () => {
  assert.deepEqual(placeOf(VIDS, "UC4"), { rank: 5, title: VIDS[4].title, videoId: VIDS[4].videoId }); assert.equal(placeOf(VIDS, "UCnone").rank, null);
  const ch = [100, 110, 90, 105, 95, 1000].map((v, i) => ({ videoId: `x${i}`, title: `t${i}`, views: v * 100, publishedAt: ago(100) })), o = outliers(ch, { now: NOW }); assert.deepEqual(o.rows.map((x) => x.videoId), ["x5"]); assert.ok(o.rows[0].times >= 3); assert.deepEqual(outliers(ch.slice(0, 3), { now: NOW }), { usual: null, rows: [] });
  assert.equal(videoIdOf("https://www.youtube.com/watch?v=abcdefghijk&t=2"), "abcdefghijk"); assert.equal(videoIdOf("https://youtu.be/abcdefghijk"), "abcdefghijk"); assert.equal(videoIdOf("hello"), null);
});

const world = ({ left = 20, off = true } = {}) => { const files = {}, calls = []; let n = left, t = NOW;
  const y = { ready: true, full: "Today's searches are used.", left: () => n, plain: () => "YouTube refused.", own: () => ({ channelId: "UC4", title: "Baker 4" }), search: async (q, o) => { n--; calls.push({ q, o }); return VIDS.slice(0, 50); }, order: async (q, o) => { n--; calls.push({ q, o, order: true }); return VIDS.slice(0, 50); }, channel: async () => ({ found: false, line: "No such channel." }), latest: async (h) => ({ channel: { found: h === "@baker", title: "Baker", line: "No channel with that @handle" }, videos: VIDS.slice(0, 30) }), video: async (v) => ({ title: "Sourdough starter", videoId: v }) };
  const d = { youtube: () => y, productOf: () => ({ name: "Bakery" }), draw: async () => Buffer.from("PNG") };
  const job = tubeJob({ load: () => files.tube ?? {}, keep: (id, k, x) => { files.tube = structuredClone(x); }, buyer: () => ({ off: () => (off ? "off" : null), live: async () => ({ ok: true, result: [{ items: [{ keyword: "sourdough starter", keyword_info: { search_volume: 90500 } }] }] }) }), today: () => new Date(t).toISOString().slice(0, 10), now: () => t, listOf: (x) => String(x ?? "").split(",").map((z) => z.trim()).filter(Boolean), d, moneyLine: () => "money", aiArgs: () => ({ ask: async (o) => { calls.push(o); return { data: { words: "BREAD", readable_small: true, one_subject: true, strong_contrast: false, face_or_object_large: true, fits_title: true, misleading: false, fixes: ["Use a darker background"] } }; }, key: "k", allowed: () => true, onUsage: () => {} }) });
  return { job, files, calls, day: (x) => { t += x * 864e5; }, y }; };
test("4 · THE SCREEN: ideas name their source, country and day; without search data no Google column; the daily cap stops the searches and says so", async () => {
  const w = world(), r = await w.job.press.ideas("p", { seed: "sourdough", country: "gb" }); assert.equal(r.ok, true, r.refused); assert.ok(w.calls.every((c) => c.o.regionCode === "GB" && c.o.relevanceLanguage === "en"));
  const v = w.job.view("p"), s = v.sections.find((x) => /ideas for/.test(x.title)); assert.match(s.read, /United Kingdom, read 2026-12-20 from \d+ videos YouTube returned/); assert.match(s.read, /YouTube does not publish how often a word is searched/); assert.ok(!s.table.cols.some((c) => /Google/.test(c)));
  assert.match((await w.job.press.file("p")).file.csv, /YouTube Data API/);
  const g = world({ off: false }); await g.job.press.ideas("p", { seed: "sourdough", country: "us" }); const gs = g.job.view("p").sections[0]; assert.ok(gs.table.cols.includes("Google searches a month")); assert.match(gs.read, /an estimate/);
  const none = world({ left: 0 }); assert.match((await none.job.press.ideas("p", { seed: "sourdough" })).refused, /searches are used/);
});
test("5 · PLACES day by day, once a week by itself; other channels; three thumbnails; a thumbnail looked at through the AI by its address", async () => {
  const w = world(); assert.equal((await w.job.press.places("p", { words: "sourdough starter\nsourdough pizza" })).ok, true); assert.ok(w.calls.every((c) => c.order)); assert.equal(await w.job.due("p"), null, "read today: not again");
  w.day(7); assert.equal((await w.job.due("p")).ok, true); const p = w.job.view("p").sections.find((x) => /places on YouTube/.test(x.title)); assert.equal(p.table.rows[0][2], 5); assert.equal(p.table.rows[0][3], 5); assert.equal(p.chart.series.length, 2);
  const o = await w.job.press.rivals("p", { channels: "@baker, @lost" }); assert.match(o.line, /1 channels read/); assert.match(o.line, /@lost: No channel/);
  assert.match((await w.job.press.thumbs("p", { thumb: "one two three four five six seven" })).refused, /six words/); assert.equal((await w.job.press.thumbs("p", { thumb: "SOURDOUGH STARTER" })).ok, true); assert.equal(w.job.view("p").sections.find((x) => x.pictures).pictures.length, 3);
  const k = await w.job.press.look("p", { video: "https://youtu.be/abcdefghijk" }); assert.match(k.line, /5 of 6 points/); assert.equal(w.calls.at(-1).image, "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg"); assert.match(w.job.view("p").sections.find((x) => /The thumbnail of/.test(x.title)).read, /an opinion, not a measurement/);
});
