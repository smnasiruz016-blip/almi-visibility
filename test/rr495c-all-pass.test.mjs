/** RR-495c · the defects the live Claude run of 21 Dec showed: SOC-08, AEO-15, SOC-09, KW-07, RNK-01, BL-07, CNT-14, BL-01.
 *  Each test fails on main: the export is new, and each asserts what the screen said wrongly on 21 Dec. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { rivalsLine, brandsOwn, mentionFeeling, DEAL } from "../desktop/search-more.mjs";
import { forumRows, realUrl, onForum, forumByName } from "../desktop/ai-watch-job.mjs";
import { fillMonthly, groupWords } from "../desktop/keyword-job.mjs";
import { rankTable, overTime } from "../desktop/rank-track.mjs";
import { contactIn, contactOf, OUTREACH_COUNT } from "../desktop/seo-jobs-more.mjs";
import { copyLine } from "../desktop/plan-job.mjs";
import { OUTREACH_SYSTEM } from "../desktop/seo-more.mjs";
import { summaryRow, authorityCells } from "../desktop/links-more.mjs";

test("SOC-08 · on the second day the line says since when growth is counted, not 'from the second day on'", () => {
  const got = [{ who: "E2 IELTS" }], two = [{ who: "E2 IELTS", on: "2026-12-20" }, { who: "E2 IELTS", on: "2026-12-21" }];
  assert.equal(rivalsLine(got, [], two, "2026-12-21"), "1 accounts read. Growth is counted since 2026-12-20.");
  assert.match(rivalsLine(got, ["@x: no such channel"], [{ who: "E2 IELTS", on: "2026-12-21" }], "2026-12-21"), /Not read: @x: no such channel\. Growth shows from the second day on\.$/);
});

test("AEO-15 · forum threads: the real address comes out of a Google redirect, and only forum pages are kept", () => {
  assert.equal(realUrl("https://google.com/goto?url=https%3A%2F%2Fwww.reddit.com%2Fr%2FOET%2Fcomments%2Fabc"), "https://www.reddit.com/r/OET/comments/abc");
  assert.equal(realUrl("https://www.google.co.uk/url?q=https://www.quora.com/x&sa=U"), "https://www.quora.com/x");
  assert.equal(realUrl("https://www.reddit.com/r/a"), "https://www.reddit.com/r/a");
  assert.ok(onForum("https://old.reddit.com/r/a") && onForum("https://ell.stackexchange.com/q/1") && !onForum("https://www.youtube.com/watch?v=1") && !onForum("https://notreddit.com/"));
  const rows = forumRows([
    { type: "organic", url: "https://google.com/goto?url=https%3A%2F%2Fwww.reddit.com%2Fr%2FOET%2Fcomments%2Fabc", title: " OET writing ", description: "d" },
    { type: "organic", url: "https://www.youtube.com/watch?v=1", title: "Share your videos with friends" },
    { type: "organic", url: "https://blog.example/oet", title: "blog" },
    { type: "discussions_and_forums", items: [{ url: "https://www.quora.com/How-to-pass-OET", title: "q" }, { url: "https://www.reddit.com/r/OET/comments/abc", title: "same thread" }] },
    { type: "people_also_ask", url: "https://www.reddit.com/r/b" },
  ]);
  assert.deepEqual(rows.map((r) => [r.n, r.url, r.title]), [[1, "https://www.reddit.com/r/OET/comments/abc", "OET writing"], [2, "https://www.quora.com/How-to-pass-OET", "q"]]);
  assert.equal(forumRows(Array.from({ length: 30 }, (_, i) => ({ type: "organic", url: `https://www.reddit.com/r/x/${i}` }))).length, 15);
});

test("SOC-09 · the brand's own site is not a mention, and a discount page is not 'badly'", () => {
  assert.ok(brandsOwn("e2language.com", "E2Language") && brandsOwn("blog.e2language.com", "E2Language") && brandsOwn("www.bettys.co.uk", "Bettys"));
  assert.ok(!brandsOwn("itechguides.com", "E2Language") && !brandsOwn("reddit.com", "E2Language") && !brandsOwn("abc.com", "ab"));
  assert.equal(mentionFeeling({ negative: 3 }, "25% off complete ebook pack discount"), "neutral");
  assert.equal(mentionFeeling({ negative: 3, positive: 1 }, "E2Language coupon code"), "neutral");
  assert.equal(mentionFeeling({ negative: 3 }, "E2Language marked my letter unfairly"), "bad");
  assert.equal(mentionFeeling({ positive: 3 }, "E2Language 25% off"), "good");
  assert.equal(mentionFeeling({}, "x"), null);
  assert.ok(DEAL.test("Promo code inside") && !DEAL.test("they offer a great course"));
});

test("KW-07 · grouped words get their searches a month; groups then lead with the most searched word", () => {
  const words = [{ text: "oet role play", monthly: null, pages: ["a", "b", "c"] }, { text: "oet speaking role play", monthly: null, pages: ["a", "b", "c"] }, { text: "oet", monthly: 9900, pages: ["z"] }];
  fillMonthly(words, [{ keyword: "OET Role Play", keyword_info: { search_volume: 90 } }, { keyword: "oet speaking role play", keyword_info: { search_volume: 140 } }, { keyword: "oet", keyword_info: { search_volume: 1 } }, { keyword_info: { search_volume: 5 } }]);
  assert.deepEqual(words.map((w) => w.monthly), [90, 140, 9900]);
  const g = groupWords(words);
  assert.deepEqual(g.map((x) => [x.lead, x.monthly, x.words.length]), [["oet", 9900, 1], ["oet speaking role play", 230, 2]]);
  assert.equal(fillMonthly([{ text: "x", monthly: null }], [])[0].monthly, null);
});

test("RNK-01 · latest positions: the newest reading comes first", () => {
  const h = { points: [{ key: "a", engine: "Google (phone)", keyword: "a", country: "gb", on: "2026-12-20", rank: 5 }, { key: "a", engine: "Google", keyword: "a", country: "gb", on: "2026-12-20", rank: 6 }, { key: "a", engine: "Google", keyword: "a", country: "gb", on: "2026-12-21", rank: 4 }] };
  const t = rankTable(h);
  assert.deepEqual(t.map((r) => [r.on, r.engine, r.rank, r.change]), [["2026-12-21", "Google", 4, 2], ["2026-12-20", "Google (phone)", 5, null]]);
});

test("BL-07 · up to 10 e-mails, each with the address the site itself shows, or its contact page, never a guess", async () => {
  assert.equal(OUTREACH_COUNT, 10); assert.match(OUTREACH_SYSTEM, /exactly one email for EACH site in the list/);
  assert.deepEqual(contactIn('<a href="mailto:Editor@Site.com?subject=x">mail</a>', "https://site.com/"), { email: "editor@site.com" });
  assert.deepEqual(contactIn('<a class="n" href="/about/contact"><span>Contact us</span></a>', "https://site.com/"), { page: "https://site.com/about/contact" });
  assert.equal(contactIn("<p>write to editor at site dot com</p>", "https://site.com/"), null);
  const pages = { "https://a.com/": '<a href="/contact">Contact</a>', "https://a.com/contact": '<a href="mailto:hi@a.com">hi</a>', "https://b.com/": "<p>none</p>", "https://c.com/": '<a href="https://c.com/kontakt">Kontakt</a>' };
  const get = async (u) => pages[u] ?? null;
  assert.deepEqual(await contactOf("a.com", get), { email: "hi@a.com", page: "https://a.com/contact" });
  assert.deepEqual(await contactOf("b.com", get), { none: true });
  assert.deepEqual(await contactOf("c.com", get), { page: "https://c.com/kontakt" });
  assert.deepEqual(await contactOf("d.com", async () => { throw new Error("down"); }), { none: true });
});

test("CNT-14 · the copy check never says 'not checked' about sentences it checked, nor 'no copy' over sentences it did not", () => {
  const two = [{ sentence: "a", hits: [] }, { sentence: "b", hits: [] }];
  const live = copyLine({ blocked: false, worst: 1, web: two, why: "DataForSEO refused this task (40101: Internal SE Server Error.).", asked: 3 });
  assert.equal(live, "No copy found in what was checked: at most 1% the same as a page of yours; 0 of 2 sentences stand word for word on other sites. The web check stopped after 2 of 3 sentences: DataForSEO refused this task (40101: Internal SE Server Error.).");
  assert.doesNotMatch(live, /web was not checked/);
  assert.equal(copyLine({ blocked: false, worst: 0, web: two, why: null, asked: 2 }), "No copy found: at most 0% the same as a page of yours; 0 of 2 sentences stand word for word on other sites.");
  assert.match(copyLine({ blocked: false, worst: 0, web: [], why: "Search data is off.", asked: 2 }), /^No copy of your own pages found; the web was not checked/);
  assert.match(copyLine({ blocked: true, worst: 40, web: [{ hits: ["x"] }], why: null, asked: 1 }), /^Do not publish this yet: at most 40%.*1 of 1 sentences/);
});

test("BL-01 · a site with no figure in the link index says so, instead of three dashes", () => {
  const none = summaryRow("almioet.almiworld.com", "almioet.almiworld.com", [{ target: "almioet.almiworld.com" }]);
  assert.equal(none.unknown, true); assert.equal(none.mine, true);
  assert.deepEqual(authorityCells(none), ["almioet.almiworld.com (you)", "not in DataForSEO’s link index yet: no link to it is known there", "", ""]);
  assert.equal(summaryRow("x.com", "y.com", []).unknown, true);
  const known = summaryRow("e2language.com", "y.com", [{ rank: 41, referring_domains: 1200, backlinks: 0 }]);
  assert.equal(known.unknown, false); assert.deepEqual(authorityCells(known), ["e2language.com", 41, 1200, 0]);
});

test("RNK-01 · the chart draws only searches with a position, and says so when there is none", () => {
  const none = { points: [{ key: "a", keyword: "a", country: "gb", engine: "Google", on: "2026-12-20", read: "2026-12-20T09:00:00Z", rank: null }, { key: "a", keyword: "a", country: "gb", engine: "Google", on: "2026-12-21", read: "2026-12-21T09:00:00Z", rank: null }] };
  const o = overTime(none); assert.equal(o.chart, undefined); assert.equal(o.title, "Your positions over time: not in the top 30 yet");
  assert.match(o.read, /^2 readings of 1 searches .* on 2 days \(2026-12-20 to 2026-12-21\): your site was not in the first 30/);
  const some = { points: [...none.points, { key: "b", keyword: "b", country: "gb", engine: "Google", on: "2026-12-21", rank: 7 }] };
  const p = overTime(some); assert.deepEqual(p.chart.series.map((x) => x.name), ["b · GB · Google"]); assert.match(p.read, /1 of 2 searches never had you in the top 30/);
});

test("AEO-15 · an opaque Google link (the 21 Dec shape): the forum is read from the website name, and the link is said to be Google's", () => {
  const g = (name, title, crumb) => ({ type: "organic", domain: "google.com", url: "https://google.com/goto?url=CAESggEBxCJF19RGSzze&gsessionid=x", website_name: name, title, breadcrumb: crumb });
  assert.equal(forumByName("Reddit · r/IMGreddit"), "reddit.com"); assert.equal(forumByName("Quora"), "quora.com"); assert.equal(forumByName("YouTube · Swoosh English"), null); assert.equal(forumByName("Redditch Tea Rooms"), null);
  const rows = forumRows([g("Reddit · r/IMGreddit", "OET Writing TIPS : r/IMGreddit", "10+ comments · 5 years ago"), g("YouTube · Swoosh English", "How to Write a Grade-A OET Nursing Letter", ""), g("edubenchmark", "OET Writing Mistakes", ""), g("Facebook · OET Letter Writing Help", "x", ""), g("Quora", "OET Writing Tips!", "https://x.quora.com › OET"), g("Reddit · r/IMGreddit", "OET Writing TIPS : r/IMGreddit", "dup")]);
  assert.deepEqual(rows.map((r) => [r.forum, r.viaGoogle, r.age, r.title]), [["Reddit · r/IMGreddit", true, "10+ comments · 5 years ago", "OET Writing TIPS : r/IMGreddit"], ["Quora", true, null, "OET Writing Tips!"]]);
});

test("LOC-02 · map places on a phone or a computer, ordinary results, and the place at the reading before", async () => {
  const { mapsTask, deviceOf, organicPlace, localHistory, cleanProfile } = await import("../desktop/local-seo.mjs");
  assert.equal(deviceOf("phone"), "mobile"); assert.equal(deviceOf("Mobile"), "mobile"); assert.equal(deviceOf(""), "desktop"); assert.equal(deviceOf("tablet"), "desktop");
  assert.deepEqual(mapsTask("cafe", { coordinate: "1,2,14z", device: "phone" }), { keyword: "cafe", location_coordinate: "1,2,14z", language_code: "en", depth: 20, device: "mobile", os: "android" });
  assert.equal(mapsTask("cafe", { location: "United Kingdom" }).device, "desktop");
  assert.equal(cleanProfile({ device: "phone" }).profile.device, "mobile");
  const res = [{ items: [{ type: "organic", url: "https://www.tripadvisor.co.uk/x", rank_group: 1 }, { type: "local_pack", url: "https://www.bettys.co.uk/" }, { type: "organic", url: "https://shop.bettys.co.uk/tea", rank_group: 4 }] }];
  assert.equal(organicPlace(res, "https://www.bettys.co.uk"), 4); assert.equal(organicPlace(res, "https://other.example"), null); assert.equal(organicPlace(res, ""), null);
  const h = localHistory([{ city: "York", keyword: "tea", device: "desktop", rank: 5, on: "2026-12-20" }, { city: "York", keyword: "tea", device: "desktop", rank: 3, on: "2026-12-22" }, { city: "York", keyword: "tea", device: "mobile", rank: 7, on: "2026-12-22" }, { city: "York", keyword: "tea", rank: 9, on: "2026-12-19" }]);
  assert.deepEqual(h.map((r) => [r.device, r.rank, r.before, r.days]), [["desktop", 3, { rank: 5, on: "2026-12-20" }, 3], ["mobile", 7, null, 1]]);
});

test("LOC-05 · a directory page that refuses the app is read from Google's own extract, and says so; a phone never runs past a sentence end", async () => {
  const { extractRow, citeCheck } = await import("../desktop/local-more.mjs");
  const p = { name: "Bettys Cafe Tea Rooms", city: "Harrogate", phone: "01423 814070", street: "1 Parliament Street", postcode: "HG1 2QU" };
  assert.deepEqual(extractRow("yell.com", "https://yell.com/x", "Bettys Cafe Tea Rooms, Harrogate. Call 01423 814070. 1 Parliament Street", p), { site: "yell.com", url: "https://yell.com/x", opened: false, fromExtract: true, name: true, phone: true, address: true, said: "1423814070" });
  assert.deepEqual(extractRow("yell.com", "u", "Tea rooms in York", p), { site: "yell.com", url: "u", opened: false });
  assert.equal(extractRow("y", "u", "Bettys Cafe Tea Rooms Harrogate, call 01423 999999", p).phone, false);
  assert.equal(citeCheck("<p>Call 01423 814070. 1 Parliament Street</p>", p).phone, true);
});

test("BL-10 · the second level: the strongest linking sites, the sites that link to them, and a picture", async () => {
  const { firstLevel, secondLevel, graphSvg, GRAPH } = await import("../desktop/links-more.mjs");
  assert.deepEqual(firstLevel([{ domain: "a.com", rank: 50 }, { domain: "b.org", rank: 70 }, { domain: "a.com", rank: 60 }, { domain: "me.com", rank: 99 }, { domain: "blog.me.com", rank: 98 }, { domain: "c.net", rank: 10 }, { domain: "d.net", rank: 5 }], "me.com"), [{ domain: "b.org", rank: 70 }, { domain: "a.com", rank: 60 }, { domain: "c.net", rank: 10 }]);
  assert.equal(GRAPH.first, 3);
  assert.deepEqual(secondLevel([{ items: [{ domain: "X.com", rank: 9 }, { domain: "b.org" }, { domain: "me.com" }, { domain: "y.com", rank: 3 }] }], "b.org", "me.com"), [{ domain: "x.com", rank: 9 }, { domain: "y.com", rank: 3 }]);
  const svg = graphSvg("me.com", [{ domain: "b.org", from: [{ domain: "x.com" }, { domain: "y.com" }] }, { domain: "a<b", from: [] }]);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/); assert.equal((svg.match(/<circle/g) ?? []).length, 5); assert.equal((svg.match(/<line/g) ?? []).length, 4); assert.ok(svg.includes("a&lt;b") && !svg.includes("a<b"));
});

test("ASO-07 · the local listing's words are ordered by that country's own search figures", async () => {
  const { localFigures, rankByFigures } = await import("../desktop/aso-watch.mjs");
  const f = localFigures([{ items: [{ keyword: "Englisch Lernen", keyword_info: { search_volume: 18100 } }, { keyword: "oet", keyword_info: { search_volume: 90 } }, { keyword: "x" }] }]);
  assert.deepEqual([...f], [["englisch lernen", 18100], ["oet", 90]]);
  assert.deepEqual(rankByFigures(["oet", "pflege app", "Englisch lernen", "medizin"], f), ["Englisch lernen", "oet", "pflege app", "medizin"]);
  assert.deepEqual(rankByFigures(["b", "a"], null), ["b", "a"]);
});
