/** RR-496 · every feature the owner unparked on 22 Dec 2026: posting (SOC-01, INT-04), the inbox (SOC-12), Google Business Profile (LOC-03,
 *  INT-07, LOC-04, LOC-06), sending (LOC-08, BL-07), WordPress redirects (WEB-18), Pinterest trends (SOC-07), the stores' consoles (ASO-08),
 *  Apple Ads' own figures (ASO-01), and the same-name filter for mentions (BL-06). Each runs the REAL code against a stand-in that keeps each
 *  network's own limits (test/support/networks-stand-in.mjs). Each test fails on main: the modules and exports are new. */
import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, createVerify } from "node:crypto";
import { outApi, postProblem, xLength, smsProblem, emailProblem, rawEmail, es256Jwt, salesUnits, playInstalls, profileDiff, tokenName, HOSTS, LIMITS } from "../desktop/out-api.mjs";
import { outJob, queueAdd, dueOf } from "../desktop/out-job.mjs";
import { keyStore, memoryBackend } from "../desktop/secrets.mjs";
import { subjectWordsOf, aboutUs } from "../desktop/links-more.mjs";
import { otherLanguage, storeIdeas } from "../desktop/aso.mjs";
import { networksStandIn, TOKEN } from "./support/networks-stand-in.mjs";

const signedIn = (keys, ...ps) => { for (const p of ps) keys.set(tokenName(p), JSON.stringify({ a: TOKEN, r: "stand-in-refresh", u: null })); };
async function rig(config = {}) { const s = await networksStandIn(config.standIn ?? {}), keys = keyStore({ backend: memoryBackend(), env: {} }), o = outApi({ keys, config: { outTestBase: s.base, ...config } }); return { s, keys, o }; }

test("limits · each network's own limit is checked before anything is sent, in plain words", () => {
  assert.equal(xLength(`${"a".repeat(250)} https://example.com/a/very/long/address/that/is/longer/than/twenty-three`), 274);
  assert.equal(postProblem("x", { text: `${"a".repeat(256)} https://e.co/x` }), null);
  assert.match(postProblem("x", { text: "a".repeat(281) }), /X allows 280 characters .* this post has 281/);
  assert.match(postProblem("instagram", { text: "hi", image: "https://e.co/a.png" }), /JPEG/);
  assert.match(postProblem("instagram", { text: Array.from({ length: 31 }, (_, i) => `#t${i}`).join(" "), image: "https://e.co/a.jpg" }), /30 hashtags; this caption has 31/);
  assert.match(postProblem("pinterest", { title: "t".repeat(101), text: "", image: "https://e.co/a.jpg", board: "1" }), /100 characters in a pin title/);
  assert.match(postProblem("gbp", { text: "Call us on 01423 814070 today" }), /phone number/);
  assert.match(postProblem("linkedin", { text: "x".repeat(3001) }), /3000/);
  assert.match(smsProblem("07700900123", "hi"), /international form/); assert.equal(smsProblem("+447700900123", "hi"), null); assert.match(smsProblem("+447700900123", "x".repeat(1601)), /1600/);
  assert.match(emailProblem("a@b.co", "two\nlines", "x"), /one line/); assert.equal(emailProblem("a@b.co", "Hello", "x"), null);
});

test("SOC-01 / INT-04 · a post on each of the five networks goes to its own API with its own headers, and comes back with its address", async () => {
  const { s, keys, o } = await rig(); signedIn(keys, "x", "linkedin", "meta", "pinterest", "google");
  try {
    const x = await o.post("x", { text: "New OET guide https://almioet.almiworld.com/" }); assert.deepEqual([x.ok, x.url], [true, "https://x.com/i/web/status/171"]);
    const li = await o.post("linkedin", { text: "Our new guide" }); assert.equal(li.url, "https://www.linkedin.com/feed/update/urn:li:share:7001/");
    const lc = s.calls.find((c) => c.path === "/rest/posts"); assert.equal(lc.body.author, "urn:li:person:abc123"); assert.equal(lc.headers["linkedin-version"], "202511"); assert.equal(lc.body.lifecycleState, "PUBLISHED");
    const fb = await o.post("facebook", { text: "Open Sunday", link: "https://www.bettys.co.uk/" }); assert.equal(fb.id, "555_9001"); assert.equal(s.calls.find((c) => /\/555\/feed$/.test(c.path) && c.method === "POST").body.access_token, "page-token");
    const ig = await o.post("instagram", { text: "Christmas cake", image: "https://cdn.example/cake.jpg" }); assert.deepEqual([ig.ok, ig.id], [true, "ig-media-1"]);
    const pin = await o.post("pinterest", { title: "Christmas cake", text: "Our recipe", image: "https://cdn.example/cake.jpg", board: "b1", link: "https://www.bettys.co.uk/" }); assert.equal(pin.url, "https://www.pinterest.com/pin/9988/");
    const g = await o.post("gbp", { text: "Christmas opening hours", link: "https://www.bettys.co.uk/", location: "accounts/1/locations/22" }); assert.equal(g.id, "accounts/1/locations/22/localPosts/77");
    /* over a limit: refused by the app, and the network never saw it */
    const before = s.calls.length, long = await o.post("x", { text: "y".repeat(300) }); assert.equal(long.ok, false); assert.equal(long.limit, true); assert.equal(s.calls.length, before);
  } finally { await s.close(); }
});

test("SOC-01 · not signed in: nothing is sent and the screen says where to connect; a foreign host is never called", async () => {
  const { s, o } = await rig();
  try { const r = await o.post("x", { text: "hello" }); assert.equal(r.ok, false); assert.match(r.why, /Not connected to X: Settings → Connections → X → Connect/); assert.equal(s.calls.length, 0); } finally { await s.close(); }
  const keys = keyStore({ backend: memoryBackend(), env: {} }); signedIn(keys, "x"); const seen = [];
  const real = outApi({ keys, fetchImpl: async (u) => { seen.push(u); return new Response(JSON.stringify({ data: { id: "1" } }), { status: 201, headers: { "content-type": "application/json" } }); } });
  await real.post("x", { text: "hi" }); assert.deepEqual(seen, ["https://api.x.com/2/tweets"]); assert.ok(HOSTS.x.every((h) => h.startsWith("https://")));
});

test("SOC-01 · a planned post waits for its time, goes out when due, and a 429 stops the run and keeps the rest waiting", async () => {
  const { s, keys, o } = await rig({ standIn: { xWindow: 1 } }); signedIn(keys, "x");
  let clock = Date.parse("2027-01-05T09:00:00Z"); const store = {}, load = (id, k) => store[`${id}/${k}`] ?? {}, keep = (id, k, v) => { store[`${id}/${k}`] = v; };
  const job = outJob({ d: { out: o, productOf: () => ({ name: "Bettys" }) }, load, keep, today: () => new Date(clock).toISOString().slice(0, 10), now: () => clock });
  try {
    for (const [t, at] of [["one", "2027-01-05T10:00:00Z"], ["two", "2027-01-05T10:05:00Z"]]) { const r = await job.parts.social.press.send("p", { network: "x", text: t, at }); assert.equal(r.ok, true); }
    assert.equal((await job.parts.social.press.senddue("p")).line, "No planned post is due."); assert.equal(s.calls.length, 0);
    clock = Date.parse("2027-01-05T10:30:00Z"); const r = await job.parts.social.press.senddue("p");
    assert.match(r.line, /^1 posts sent, 0 refused; stopped: X says too many requests for now \(wait 900 seconds\)/);
    assert.deepEqual(store["p/out"].queue.map((q) => q.state), ["sent", "waiting"]);
    assert.match(queueAdd([], { network: "x", text: "late", at: "2020-01-01 10:00" }, clock).refused, /passed/);
    assert.equal(dueOf([{ state: "waiting", approved: false, at: "2020-01-01T00:00:00Z" }], clock).length, 0, "an unapproved post is never due");
  } finally { await s.close(); }
});

test("SOC-01 · an APPROVED row of the client's own posting plan is sent when its time comes and marked with its address; one waiting for approval is not", async () => {
  const { s, keys, o } = await rig(); signedIn(keys, "linkedin");
  const clock = new Date(2027, 0, 5, 12, 0).getTime(), store = { "p/social": { plan: [{ id: "a", net: "LinkedIn", date: "2027-01-05", time: "11:00", text: "Approved one", state: "approved", by: "Ann" }, { id: "b", net: "LinkedIn", date: "2027-01-05", time: "11:00", text: "Not yet", state: "waits for approval" }] } };
  const job = outJob({ d: { out: o }, load: (id, k) => store[`${id}/${k}`] ?? {}, keep: (id, k, v) => { store[`${id}/${k}`] = v; }, today: () => "2027-01-05", now: () => clock });
  try { await job.due("p"); const plan = store["p/social"].plan; assert.equal(plan[0].state, "posted by the app"); assert.match(plan[0].url, /linkedin\.com\/feed\/update/); assert.equal(plan[1].state, "waits for approval"); assert.equal(s.calls.filter((c) => c.path === "/rest/posts").length, 1); } finally { await s.close(); }
});

test("SOC-12 · one inbox of YouTube, Facebook and Instagram comments without an answer; the answer goes to that network", async () => {
  const { s, keys, o } = await rig(); signedIn(keys, "google", "meta");
  try {
    const r = await o.inbox({ youtubeChannel: "UC1" }); assert.deepEqual(r.items.map((i) => `${i.network}:${i.id}`), ["youtube:yc1", "facebook:c1", "instagram:ic1"], "answered threads and the Page's own comment are left out");
    assert.equal((await o.reply("youtube", "yc1", "Yes, out now")).ok, true); assert.equal(s.calls.find((c) => c.path === "/youtube/v3/comments").body.snippet.parentId, "yc1");
    assert.equal((await o.reply("instagram", "ic1", "From £5")).ok, true); assert.ok(s.calls.some((c) => c.path.endsWith("/ic1/replies")));
    assert.match((await o.reply("instagram", "ic1", "x".repeat(2201))).why, /2200/);
  } finally { await s.close(); }
});

test("LOC-03 / INT-07 / LOC-06 · the Business Profile: locations, reviews, 30 days of Google's own numbers, the record compared, and Google made to match", async () => {
  const { s, keys, o } = await rig(); signedIn(keys, "google");
  try {
    const l = await o.gbpLocations(); assert.equal(l.locations[0].path, "accounts/1/locations/22");
    const rv = await o.gbpReviews(l.locations[0].path); assert.deepEqual([rv.total, rv.average, rv.reviews.filter((x) => !x.answered).length], [2, 4.6, 1]);
    const n = await o.gbpNumbers("locations/22", { from: "2026-11-22", to: "2026-12-22" }); assert.deepEqual([n.views, n.calls, n.site, n.directions], [11 + 22 + 33 + 44, 55, 66, 77]);
    const diff = profileDiff(l.locations[0], { name: "Bettys Harrogate", phone: "+44 1423 814070", site: "https://www.bettys.co.uk", address: "" }); assert.deepEqual(diff.map((x) => x.same), [true, true, true, true]);
    const off = profileDiff(l.locations[0], { name: "Bettys Café Tea Rooms", phone: "01423 000000" }); assert.deepEqual(off.filter((x) => !x.same).map((x) => x.what), ["name", "phone"]);
    const m = await o.gbpMatch("locations/22", { name: "Bettys Café Tea Rooms" }); assert.deepEqual(m.changed, ["title"]); assert.equal(s.calls.find((c) => c.method === "PATCH").query.updateMask, "title");
    assert.equal((await o.gbpAnswer("accounts/1/locations/22/reviews/r1", "Thank you!")).ok, true);
  } finally { await s.close(); }
});

test("LOC-08 / BL-07 · e-mail through the client's Gmail as one RFC 822 message; SMS through the client's Twilio, its own limits kept", async () => {
  const { s, keys, o } = await rig({ outTwilio: { sid: "AC123", from: "+441234567890" } }); signedIn(keys, "google"); keys.set("OUT_TWILIO_TOKEN", "twilio-token");
  try {
    assert.equal((await o.email({ to: "editor@site.example", subject: "Thank you for mentioning Bettys", body: "Hello,\nCould you…" })).ok, true);
    const raw = Buffer.from(s.calls.find((c) => c.path.endsWith("/messages/send")).body.raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString(); assert.match(raw, /^To: editor@site\.example\r\nSubject: =\?UTF-8\?B\?/); assert.match(raw, /Content-Type: text\/plain; charset=UTF-8/);
    const sms = await o.sms({ to: "+447700900123", body: "Would you leave us a review? https://g.page/r/x" }); assert.deepEqual([sms.ok, sms.state], [true, "queued"]);
    const before = s.calls.length; assert.equal((await o.sms({ to: "+447700900123", body: "x".repeat(1601) })).limit, true); assert.equal(s.calls.length, before);
    assert.equal(rawEmail({ to: "a@b.co", subject: "Hi", body: "x" }).includes("="), false, "base64url without padding");
  } finally { await s.close(); }
});

test("LOC-08 · review requests: e-mail and SMS sent to the people the client gave, each shown masked; nothing without a link", async () => {
  const { s, keys, o } = await rig({ outTwilio: { sid: "AC123", from: "+441234567890" } }); signedIn(keys, "google"); keys.set("OUT_TWILIO_TOKEN", "twilio-token");
  const store = { "p/local": { ask: { page: "https://www.bettys.co.uk/review-us.html" } } }, job = outJob({ d: { out: o, productOf: () => ({ name: "Bettys" }) }, load: (id, k) => store[`${id}/${k}`] ?? {}, keep: (id, k, v) => { store[`${id}/${k}`] = v; }, today: () => "2026-12-22", now: () => Date.now() });
  try { const r = await job.parts.local.press.asks("p", { people: "ann@example.com\n+447700900123" }); assert.equal(r.line, "2 review requests sent."); assert.equal(s.calls.filter((c) => /messages\/send|Messages\.json/.test(c.path)).length, 2); assert.doesNotMatch(JSON.stringify(store["p/out"]), /ann@example\.com|900123/); } finally { await s.close(); }
});

test("WEB-18 · a redirect put on the client's WordPress site through the Redirection plugin; a site without the plugin says so", async () => {
  const { s, o } = await rig();
  try {
    const r = await o.wpRedirect({ site: "https://shop.example/", user: "editor", password: "app pass word", from: "/old-page", to: "/new-page" }); assert.equal(r.ok, true);
    const c = s.calls.find((x) => x.path === "/wp-json/redirection/v1/redirect"); assert.deepEqual([c.body.url, c.body.action_data.url, c.body.action_code, c.body.match_type], ["/old-page", "/new-page", 301, "url"]);
    assert.match((await o.wpRedirect({ site: "https://shop.example/", user: "editor", password: "wrong", from: "/a", to: "/b" })).why, /application password/);
    assert.match((await o.wpRedirect({ site: "https://shop.example/", user: "editor", password: "app pass word", from: "old", to: "/b" })).why, /\/old-page/);
  } finally { await s.close(); }
});

test("SOC-07 · Pinterest's own trending words, with Pinterest's growth figures; a region Pinterest does not have is refused", async () => {
  const { s, keys, o } = await rig(); signedIn(keys, "pinterest");
  try { const r = await o.pinTrends({ region: "GB+IE", kind: "seasonal" }); assert.deepEqual(r.rows[1], { keyword: "christmas cake", week: 30, month: 210, year: 15 }); assert.match(s.calls[0].path, /\/v5\/trends\/keywords\/GB%2BIE\/top\/seasonal$/); assert.match((await o.pinTrends({ region: "XX" })).why, /own regions/); } finally { await s.close(); }
});

test("ASO-08 / ASO-01 · App Store Connect (ES256 JWT), Google Play installs (UTF-16 report) and Apple Ads' own search terms (orgId context)", async () => {
  const kp = generateKeyPairSync("ec", { namedCurve: "P-256" }), pem = kp.privateKey.export({ type: "pkcs8", format: "pem" });
  const { s, keys, o } = await rig({ outAppStore: { issuer: "iss-1", kid: "KID1", vendor: "8800" }, outAppleAds: { clientId: "SEARCHADS.c1", teamId: "SEARCHADS.t1", kid: "k2", orgId: "4455" } });
  keys.set("OUT_APPSTORE_KEY", Buffer.from(pem).toString("base64")); keys.set("OUT_APPLEADS_KEY", Buffer.from(pem).toString("base64")); signedIn(keys, "google");
  try {
    const a = await o.appStoreSales({ day: "2026-12-20" }); assert.deepEqual(a.apps, [{ app: "AlmiOET", id: "6700000001", units: 15, downloads: 12 }]);
    const jwt = s.calls.find((c) => c.path === "/v1/salesReports").headers.authorization.slice(7), [h, b, sig] = jwt.split("."), v = createVerify("SHA256"); v.update(`${h}.${b}`);
    assert.equal(v.verify({ key: kp.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url")), true); assert.equal(JSON.parse(Buffer.from(b, "base64url")).aud, "appstoreconnect-v1");
    const p = await o.playInstalls({ bucket: "pubsite_prod_rev_1", pkg: "com.almi.oet", month: "202612" }); assert.deepEqual(p.days.map((d) => d.installs), [4, 6]);
    const t = await o.appleTerms({ campaign: "123", from: "2026-11-22", to: "2026-12-22" }); assert.deepEqual(t.rows.map((r) => [r.term, r.impressions]), [["oet test", 2210], ["oet practice", 940]]);
  } finally { await s.close(); }
  assert.deepEqual(salesUnits(Buffer.from("no report")), []); assert.deepEqual(playInstalls(Buffer.from("x")), []);
});

test("sign-in · the network's own page with a PKCE proof; the token is kept only in the secure store and never shown", async () => {
  const { s, keys, o } = await rig({ outClients: { x: "x-client" } }); keys.set("OUT_X_SECRET", "x-secret-value");
  try {
    const st = o.start("x", "http://127.0.0.1:9/oauth/out"), u = new URL(st.url); assert.equal(u.origin + u.pathname, "https://x.com/i/oauth2/authorize"); assert.equal(u.searchParams.get("code_challenge_method"), "S256");
    const r = await o.finish({ code: "good-code", state: u.searchParams.get("state") }); assert.deepEqual(r, { ok: true, connection: "x" });
    assert.equal(s.calls[0].headers.authorization, `Basic ${Buffer.from("x-client:x-secret-value").toString("base64")}`); assert.match(s.calls[0].body.code_verifier, /^[\w-]{43}$/);
    assert.equal(createHash("sha256").update(s.calls[0].body.code_verifier).digest("base64url"), u.searchParams.get("code_challenge"));
    const shown = JSON.stringify(o.status()); assert.equal(o.status().x.connected, true); assert.doesNotMatch(shown, new RegExp(`${TOKEN}|stand-in-refresh|x-secret-value`));
    assert.match((await o.finish({ code: "good-code", state: "not-ours" })).why, /not started here/);
  } finally { await s.close(); }
});

test("BL-06 · same-name pages are left out: a word of the business's own subject or town must stand near the name (the real rows of 22 Dec)", () => {
  const subject = subjectWordsOf({ what: "Cafe tea rooms and bakery in Yorkshire, England", towns: ["Harrogate"], name: "Bettys" });
  assert.deepEqual(subject, ["cafe", "tea", "bakery", "yorkshire", "harrogate"]);
  assert.equal(aboutUs("Bettys, Harrogate | Food | The Guardian", "Bettys", subject), "harrogate");
  assert.equal(aboutUs("Bettys & Taylors welcome new Chief Executive | Harrogate Informer", "Bettys", subject), "harrogate");
  for (const other of ["Sendung verpasst? Bettys Diagnose: Staffel 11, Folge 8 (ZDF)", "Bettys Bay bønnetid desember 2026", "New Year's Eve Party with The Dead Bettys - Aztec Shawnee Theater", "Raptiel: Bettys 50."]) assert.equal(aboutUs(other, "Bettys", subject), null, other);
  assert.equal(aboutUs(`Bettys ${"x ".repeat(300)} tea`, "Bettys", subject), null, "a subject word far from the name does not count");
});

test("limits table · the figures the screens and the stand-in use are the networks' own", () => { assert.deepEqual([LIMITS.x.text, LIMITS.instagram.text, LIMITS.pinterest.title, LIMITS.pinterest.text, LIMITS.gbp.text, LIMITS.sms.text], [280, 2200, 100, 800, 1500, 1600]); assert.equal(es256Jwt.length, 1); });

test("INT-05 · Google Analytics read with the client's own sign-in gives the same landing-page rows as its export file, with the share from AI assistants", async () => {
  const { s, keys, o } = await rig(); signedIn(keys, "google"); const store = {}, job = outJob({ d: { out: o }, load: (id, k) => store[`${id}/${k}`] ?? {}, keep: (id, k, v) => { store[`${id}/${k}`] = v; }, today: () => "2026-12-22", now: () => Date.now() });
  try { const r = await job.parts.site.press.ga4("p", { property: "312345678" }); assert.equal(r.ok, true); const l = store["p/site"].landing; assert.equal(l.total, 120); assert.equal(l.ai, 7); assert.match(l.via, /Google Analytics API, 2026-11-24 to 2026-12-22/); assert.deepEqual(s.calls[0].body.dimensions.map((d) => d.name), ["landingPagePlusQueryString", "sessionSource"]); assert.match((await o.ga4Csv({ property: "G-ABC" })).why, /property id/); } finally { await s.close(); }
});

test("ASO-01 · a US English store list keeps English words only (live, 21 Dec: many words in other languages)", () => {
  const lists = [{ app: { title: "A" }, items: ["oet practice", "oet prüfung", "oet para enfermeras", "oet exam app"].map((keyword, i) => ({ keyword_data: { keyword, keyword_info: { search_volume: 100 - i } }, ranked_serp_element: { serp_item: { rank_absolute: 3 } } })) }];
  assert.deepEqual(storeIdeas(lists, "oet").map((r) => r.text), ["oet practice", "oet exam app"]); assert.equal(otherLanguage("oet für pflege", "oet"), true); assert.equal(otherLanguage("oet für pflege", "oet prüfung"), false, "a German seed keeps German words");
});

test("sign-in · LinkedIn, X, Meta and Pinterest come back to ONE fixed local address (their apps accept only the exact one); Google to the app's own port; only the networks' own sign-in pages are opened", () => {
  const M = readFileSync(new URL("../desktop/main.mjs", import.meta.url), "utf8");
  assert.match(M, /export const OUT_CALLBACK_PORT = 47913;/); assert.match(M, /OUT\.start\(p, p === "google" \? .*: outCallback\(\)\)/); assert.match(M, /outCallbackServer\.listen\(port, "127\.0\.0\.1"\)/);
  assert.match(M, /const openNetworkSignin = browserOpener\(\{ only: Object\.values\(OUT_PROVIDERS\)\.map\(\(p\) => p\.auth\)/); assert.match(M, /out: CONFIG\.secretsFromEnvOnly === true \? null : OUT/, "never in the server's runner");
});
