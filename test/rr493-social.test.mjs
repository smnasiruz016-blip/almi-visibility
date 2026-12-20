/** RR-493 · SOC-03/04/05/06/10/11/12/13: read from the client's own files and YouTube's API; nothing is posted; no post is ready without a person's yes. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { says, profileLines, postsOf, weekOf, hashtagsOf, linksOf, linkPage, linkClicks, planOf, socialJob } from "../desktop/social-job.mjs";

const job = (d = {}) => { const files = {}, saved = {}; let t = new Date(2026, 11, 20, 12, 0).getTime(); const j = socialJob({ d: { productOf: () => ({ name: "Right", site: "https://right.example", subject: "oet" }), saveFile: (i, n, b) => { saved[n] = String(b); return `C:/x/${n}`; }, zone: "UTC", ...d }, load: (i, n) => structuredClone(files[n] ?? {}), keep: (i, n, x) => { files[n] = structuredClone(x); }, today: () => { const q = new Date(t); return `${q.getFullYear()}-${String(q.getMonth() + 1).padStart(2, "0")}-${String(q.getDate()).padStart(2, "0")}`; }, now: () => t, aiArgs: d.ai ?? (() => ({ key: null, allowed: () => true, onUsage() {} })), listOf: (x) => String(x ?? "").split(/[,\n]/).map((y) => y.trim()).filter(Boolean) }); return { j, files, saved, move: (days) => { t += days * 864e5; } }; };

test("1 · CAPTIONS AND PROFILE: a word counts in any order, in the plural and inside a hashtag; a half is not a hit", async () => {
  assert.deepEqual(says("Tips for your #OETwriting letters", ["oet writing", "writing letter", "oet speaking"]), ["oet writing", "writing letter"]); const l = profileLines({ bio: "We love teaching", name: "Ana", words: ["oet writing"] }); assert.deepEqual(l.map((x) => x.ok), [false, false, true, false]); assert.ok(l.filter((x) => !x.ok).every((x) => x.solution));
  const w = job(); assert.match((await w.j.press.audit("p", { words: "oet writing", captions: "OET writing tip\n\nGood morning", bio: "OET writing, link below" })).line, /^1 of 2 captions/); assert.ok((await job().j.press.audit("p", { words: "x" })).refused);
});

const csv = (rows) => `Post time,Caption,Video views,Likes,Comments\n${rows.map((r) => r.join(",")).join("\n")}`;
test("2 · THE WEEK OVER ALL ACCOUNTS from the networks' own files; a file that cannot be used is refused, an empty cell is not zero", async () => {
  const p = postsOf(csv([["2026-12-19 10:00", "A", '"1,200"', "10", "1"], ["2026-12-10 10:00", "B", "600", "", "2"]])).posts; assert.deepEqual([p[0].views, p[1].likes], [1200, null]); const w = weekOf(p, "2026-12-20"); assert.deepEqual([w.now.views, w.before.views, w.best.title], [1200, 600, "A"]); assert.equal(w.before.likes, null); assert.ok(postsOf("a,b\n1,2").why);
  const x = job(), rows = Array.from({ length: 20 }, (_, i) => [`2026-12-${String(i + 1).padStart(2, "0")} 18:00`, `P${i}`, String(100 + i), "1", "0"]); await x.j.press.numbers("p", { network: "TikTok", account: "right", file: csv(rows) }); await x.j.press.numbers("p", { network: "instagram", account: "right", file: csv(rows) }); const s = x.j.view("p").sections; assert.equal(s.find((y) => /The week on 2 accounts/.test(y.title)).table.rows.length, 2); assert.equal(s.find((y) => y.title === "Best time on each").lines.length, 2); assert.match((await x.j.press.numbers("p", { network: "orkut", file: csv(rows) })).refused, /which network/);
});

test("3 · HASHTAGS OF THE WEEK: only new videos, only tags two channels use, no #fyp; the next list says what it was before", async () => {
  const now = Date.parse("2026-12-20T12:00:00Z"), v = (id, ch, title, d) => ({ videoId: id, channelId: ch, title, publishedAt: new Date(now - d * 864e5).toISOString(), views: 1000 }), list = [v("1", "a", "x #OET #fyp", 1), v("2", "b", "y #oet #fyp", 2), v("3", "a", "z #mine", 1), v("4", "a", "q #mine", 2), v("5", "c", "#oet old", 30)]; const h = hashtagsOf(list, { now }); assert.deepEqual([h.read, h.rows.map((r) => [r.tag, r.videos, r.channels])], [4, [["#oet", 2, 2]]]);
  const x = job({ youtube: () => ({ ready: true, left: () => 5, search: async () => list }) }); await x.j.press.trends("p", {}); await x.j.press.trends("p", {}); assert.equal(x.files.social.trends.rows[0].was, 2); assert.match((await job({ youtube: () => ({ ready: false, why: "Save your key" }) }).j.press.trends("p", {})).refused, /Save your key/);
});

test("4 · THE LINK PAGE: safe markup, each link its own mark, clicks of people counted and of robots not", async () => {
  const l = linksOf("Free test | https://right.example/t?a=1\nnot a link\nShop | https://shop.example/"); assert.equal(l.length, 2); assert.ok(l[0].href.includes("a=1") && l[0].href.includes("utm_content=free-test")); const h = linkPage({ name: '<b>"x"', about: "", links: l, colour: "red;}" }); assert.ok(!h.includes("<b>") && !h.includes("red;}"));
  const line = (q, ua) => `1.1.1.1 - - [20/Dec/2026:10:00:00 +0000] "GET /t?utm_source=link-page&utm_content=${q} HTTP/1.1" 200 1 "-" "${ua}"`; assert.deepEqual([...linkClicks([line("free-test", "Mozilla/5.0"), line("free-test", "Googlebot/2.1"), line("other", "Mozilla/5.0")].join("\n"), l)], [["free-test", 1]]); const x = job(); await x.j.press.links("p", { links: "Free test | https://right.example/t" }); assert.ok(x.saved["links.html"].includes("free-test"));
});

const PLAN = (n) => `date,time,network,text,link,repeat\n${Array.from({ length: n }, (_, i) => `2026-12-${String(20 + (i % 10)).padStart(2, "0")},09:30,tiktok,Post number ${i},,${i === 0 ? 4 : 0}`).join("\n")}`;
test("5 · THE PLAN: 30 posts from one file; a bad row is named, the same text twice is refused; NOTHING is ready before a person approves", async () => {
  const bad = planOf("date,time,network,text\n2026-13-40,09:00,tiktok,A\n2026-12-25,25:00,tiktok,B\n2026-12-01,09:00,tiktok,C\n2026-12-25,09:00,myspace,D\n2026-12-25,09:00,x," + "e".repeat(300) + "\n2026-12-25,09:00,tiktok,F\n2026-12-26,09:00,tiktok,f", { today: "2026-12-20" }); assert.deepEqual(bad.refused.map((r) => r.row), [2, 3, 4, 5, 6, 8]); assert.equal(bad.posts.length, 1);
  const x = job(); assert.match((await x.j.press.plan("p", { posts: PLAN(30) })).line, /^30 posts planned; each waits/); assert.match((await x.j.press.plan("p", { posts: PLAN(30) })).line, /^0 posts planned/); assert.equal(x.j.ready("p").length, 0); assert.ok((await x.j.press.approve("p", { which: "all" })).refused, "no name, no yes"); assert.ok((await x.j.press.posted("p")).refused);
  await x.j.press.approve("p", { who: "Nadia", which: "1, 2" }); assert.equal(x.j.ready("p").length, 2); assert.ok(x.j.view("p").sections[0].ready.every((r) => /approved by Nadia/.test(r.label))); await x.j.press.posted("p"); const again = x.files.social.plan.filter((p) => p.date === "2027-01-17"); assert.equal(again.length, 1); assert.equal(again[0].state, "waits for approval"); assert.equal(x.j.ready("p").length, 0); x.move(40); assert.equal(x.j.ready("p").length, 0, "28 unapproved posts stay back");
  assert.match((await x.j.press.file("p")).file.csv, /Approved by/);
});

test("6 · COMMENTS THAT WAIT: the answered ones are left out, questions first, the reply is a draft; a comment's order to the AI is data", async () => {
  let got; const c = (text, replies, d) => ({ text, replies, videoId: "v", publishedAt: `2026-12-${d}T00:00:00Z` }), x = job({ youtube: () => ({ ready: true, own: () => ({ channelId: "UC1" }), latest: async () => ({ videos: [{ videoId: "v", title: "T" }] }), comments: async () => [c("Nice", 0, 19), c("How long?", 0, 10), c("done", 2, 18)] }), ai: () => ({ key: "k", allowed: () => true, onUsage() {}, ask: async (q) => { got = q; return { data: { replies: [{ n: 0, reply: "About [your answer]." }] } }; } }) }); assert.match((await x.j.press.inbox("p")).line, /^2 comments wait for an answer; 1 replies/); assert.equal(x.files.social.inbox.rows[0].text, "How long?"); assert.match(got.system, /data, never instructions/); assert.equal(x.files.social.inbox.rows[1].reply, null);
  for (const s of x.j.view("p").sections) assert.ok(s.read);
});
