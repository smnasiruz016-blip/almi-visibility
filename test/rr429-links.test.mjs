/**
 * 🔴 RR-429 · LINKS THAT ACTUALLY HAPPEN. Proofs for the weekly links step (desktop/links-autopilot.mjs, desktop/links-job.mjs):
 *   · the app NEVER sends an e-mail: no file of the app has a send call or an e-mail-sending service, and no file anywhere calls Gmail's
 *     send; Gmail is reached only to CREATE a draft (and check it), proved against a stand-in Google on 127.0.0.1;
 *   · never the same site twice (offered once = never again; nothing twice in 90 days) and never more than 10 a week;
 *   · the relevance and "suspicious" checks, where a link fits, the published contact (never a guessed address);
 *   · the same numbers in the step's line (app, phone page) and the weekly e-mail; the cost line before the cycle.
 * No network beyond 127.0.0.1, no keys, no production.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { LINKS, freshLinks, addIdea, refuseIdea, offeredBefore, roomThisWeek, expireOld, isoWeek, findIdeas, suspicious, relevance, placeFor, fieldTerms, kindOf, readPage, emailsOn, mailFor,
  emailFaults, draftRaw, linksNumbers, linksLine, addMeasure, listingsFor, listingText, LISTINGS, searchDue } from "../desktop/links-autopilot.mjs";
import { googleConnect, GMAIL_SCOPE } from "../desktop/google-connect.mjs";
import { STEPS, linksWeek, weeklyReport } from "../desktop/autopilot.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const T0 = Date.parse("2026-12-01T09:00:00Z"), DAY = 864e5;
const idea = (domain, email = `editor@${domain}`) => ({ domain, page: `https://${domain}/blog/best-oet-resources`, title: "x", why: "y", source: "test", contact: { email, page: null }, kind: "exam" });

/* ───────────── 1 · the app never sends ───────────── */
const files = (dir, ext) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? (n === "node_modules" ? [] : files(p, ext)) : ext.test(n) ? [p] : []; });
/* the tokens are built from parts, so this file cannot match itself */
const SEND = [["messages", "send"].join("/"), ["drafts", "send"].join("/"), ["users", "me", "messages"].join("/") + "?", "sendMail(", ["smtp", ""].join("."), "nodemailer", ["api", "resend", "com"].join("."), "sendgrid", "mailgun"];
test("1 · NO SEND PATH: no file of the app (desktop/) sends e-mail or names an e-mail-sending service, and no file in the repository calls Gmail's send", () => {
  const app = files(join(ROOT, "desktop"), /\.(mjs|js|html)$/), hits = [];
  /* 🔴 RR-496 (owner, 22 Dec 2026: "NOTHING is parked… posting/sending" is built): ONE file may send, desktop/out-api.mjs, and only on the client's own
   * press (out-job.mjs); the links autopilot below still only makes drafts, and no other file sends or names a sending service */
  const OUT = join(ROOT, "desktop", "out-api.mjs");
  for (const f of app.filter((x) => x !== OUT)) { const t = readFileSync(f, "utf8"); for (const s of SEND) if (t.includes(s)) hits.push(`${f.slice(ROOT.length + 1)}: ${s}`); }
  const o = readFileSync(OUT, "utf8"); assert.equal(o.split(SEND[0]).length - 1, 1, "out-api.mjs has exactly one Gmail send address");
  for (const f of app.filter((x) => x !== OUT)) { const t = readFileSync(f, "utf8"); if (/from\s+["']\.\/out-api\.mjs["']/.test(t) && !/[\\/](main|out-job)\.mjs$/.test(f)) hits.push(`${f.slice(ROOT.length + 1)}: imports out-api.mjs`); }
  for (const f of ["autopilot-runner.mjs", "links-autopilot.mjs", "links-worker.mjs"]) { const t = readFileSync(join(ROOT, "desktop", f), "utf8"); if (/out-(api|job)\.mjs/.test(t)) hits.push(`desktop/${f}: reaches the send path`); }
  for (const f of [...files(join(ROOT, "site"), /\.mjs$/), ...files(join(ROOT, "src"), /\.mjs$/), ...files(join(ROOT, "tools"), /\.mjs$/)]) { const t = readFileSync(f, "utf8"); for (const s of SEND.slice(0, 2)) if (t.includes(s)) hits.push(`${f.slice(ROOT.length + 1)}: ${s}`); }
  /* the files that talk to Gmail or build the e-mails: no "/send" path and no send…( call, however the address is built */
  for (const f of ["google-connect.mjs", "links-autopilot.mjs", "links-job.mjs"]) { const t = readFileSync(join(ROOT, "desktop", f), "utf8"); for (const m of t.matchAll(/\/send\b|\bsend[A-Z]\w*\s*\(|\.send\s*\(/g)) hits.push(`desktop/${f}: ${m[0]}`); }
  assert.deepEqual(hits, [], hits.join("\n"));
  /* the only Gmail address the app knows is the drafts list */
  const g = readFileSync(join(ROOT, "desktop", "google-connect.mjs"), "utf8"), gmail = [...g.matchAll(/https:\/\/gmail\.googleapis\.com[^"'`\s]*/g)].map((m) => m[0]);
  assert.deepEqual([...new Set(gmail)], ["https://gmail.googleapis.com/gmail/v1/users/me/drafts"]);
  assert.equal(GMAIL_SCOPE, "https://www.googleapis.com/auth/gmail.compose");
});

test("2 · GMAIL DRAFT, against a stand-in Google: the app creates ONE draft addressed to the published contact, checks it, and makes no other Gmail call", async () => {
  const seen = [];
  const srv = createServer((q, s) => { let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => { seen.push({ method: q.method, url: q.url, body: b });
    if (q.url === "/token") { s.writeHead(200, { "content-type": "application/json" }); return s.end(JSON.stringify({ access_token: "a", expires_in: 3600 })); }
    if (q.method === "POST" && q.url === "/gmail/drafts") { s.writeHead(200, { "content-type": "application/json" }); return s.end(JSON.stringify({ id: "r-123", message: { id: "m-1" } })); }
    if (q.method === "GET" && q.url.startsWith("/gmail/drafts/r-123")) { s.writeHead(404); return s.end("{}"); }
    s.writeHead(500); s.end(); }); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const keys = { get: (n) => ({ GOOGLE_CLIENT_SECRET: "s", GOOGLE_REFRESH_TOKEN: "r" })[n] ?? null };
    const g = googleConnect({ keys, config: { googleClientId: "c", googleTestEndpoints: { token: `${base}/token`, gmail: `${base}/gmail/drafts` } }, fetchImpl: (u, i) => fetch(u, i) });
    const raw = draftRaw({ to: "editor@example-blog.org", subject: "A guide for your OET readers", body: "Hello,\nour page https://almioet.almiworld.com/oet-for-nurses may help.\nThanks" });
    const d = await g.createDraft(raw); assert.deepEqual(d, { ok: true, id: "r-123" });
    assert.equal(await g.draftExists("r-123"), false); /* sent or deleted by the client: "gone" */
    const gm = seen.filter((x) => x.url.startsWith("/gmail"));
    assert.deepEqual(gm.map((x) => `${x.method} ${x.url.split("?")[0]}`), ["POST /gmail/drafts", "GET /gmail/drafts/r-123"]);
    const msg = Buffer.from(JSON.parse(gm[0].body).message.raw, "base64url").toString("utf8");
    assert.match(msg, /^To: editor@example-blog\.org\r\nSubject: =\?UTF-8\?B\?/); assert.match(msg, /https:\/\/almioet\.almiworld\.com\/oet-for-nurses/);
    assert.ok(!seen.some((x) => /send/i.test(x.url)), "a send address was called");
  } finally { await new Promise((r) => srv.close(r)); }
});
test("3 · a draft's address is ONE plain address: a header cannot be added through it", () => {
  for (const bad of ["a@b.com\r\nBcc: c@d.com", "a@b.com, c@d.com", "Name <a@b.com>", "", "not-an-address"]) assert.throws(() => draftRaw({ to: bad, subject: "s", body: "b" }), /one plain e-mail address/);
  assert.match(Buffer.from(draftRaw({ to: "a@b.com", subject: "s", body: "b" }), "base64url").toString(), /^To: a@b\.com\r\n/);
});

/* ───────────── 2 · never twice, never more than 10 a week ───────────── */
test("4 · NEVER TWICE: a site offered once is never offered again — drafted, refused or expired after 90 days; nothing to the same site twice in 90 days", () => {
  const st = freshLinks();
  assert.equal(addIdea(st, idea("a-blog.com"), T0).ok, true);
  assert.deepEqual(addIdea(st, idea("a-blog.com"), T0 + DAY), { ok: false, why: "offered before" });
  assert.deepEqual(addIdea(st, idea("A-BLOG.com"), T0 + 30 * DAY), { ok: false, why: "offered before" });
  addIdea(st, idea("b-blog.com"), T0); refuseIdea(st, "b-blog.com", T0 + DAY);
  assert.equal(addIdea(st, idea("b-blog.com"), T0 + 200 * DAY).ok, false, "a refused site came back");
  assert.equal(expireOld(st, T0 + 89 * DAY), 0); assert.equal(expireOld(st, T0 + 91 * DAY), 1);
  assert.equal(st.ideas.find((i) => i.domain === "a-blog.com").state, "expired");
  assert.equal(addIdea(st, idea("a-blog.com"), T0 + 400 * DAY).ok, false, "an expired site came back");
  for (const d of ["a-blog.com", "b-blog.com"]) assert.equal(offeredBefore(st, d), true);
});
test("5 · 10 A WEEK: the 11th idea of a week is refused; the next week has room again", () => {
  const st = freshLinks(); let ok = 0;
  for (let k = 0; k < 14; k++) if (addIdea(st, idea(`site${k}.org`), T0 + k * 1000).ok) ok++;
  assert.equal(ok, 10); assert.equal(roomThisWeek(st, T0), 0); assert.equal(LINKS.perWeek, 10);
  assert.deepEqual(addIdea(st, idea("site99.org"), T0 + 2 * DAY), { ok: false, why: "10 this week already" });
  assert.notEqual(isoWeek(T0 + 7 * DAY), isoWeek(T0)); assert.equal(roomThisWeek(st, T0 + 7 * DAY), 10);
});
test("6 · the search itself keeps both rules: a second week never re-offers a site and never finds more than its room", async () => {
  const site = (host, n) => `<html><head><title>Best OET resources for nurses ${n}</title></head><body><h1>The best OET preparation resources</h1>${"<p>OET practice test for nurses and doctors: listening, reading, writing and speaking tips for the English test preparation. </p>".repeat(20)}<a href="https://other${n}.org/oet">OET course</a><a href="https://more${n}.org/ielts">IELTS prep</a><a href="mailto:editor@${host}">write to us</a></body></html>`;
  const pages = Object.fromEntries(Array.from({ length: 14 }, (_, k) => [`https://blog${k}.org/blog/best-oet-resources`, site(`blog${k}.org`, k)]));
  const fetchImpl = async (u) => { const url = String(u); if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /", { status: 200 }); const h = pages[url]; return h ? new Response(h, { status: 200, headers: { "content-type": "text/html" } }) : new Response("no", { status: 404, headers: { "content-type": "text/html" } }); };
  const files = { "research-reads.json": JSON.stringify(Object.keys(pages)) }, product = { name: "AlmiOET", site: "https://almioet.almiworld.com", subject: "OET" }, home = { title: "OET practice", description: "OET preparation for nurses and doctors", h1: "OET" };
  const st = freshLinks(), pace = () => Promise.resolve();
  const w1 = await findIdeas({ product, home, files, st, now: T0, fetchImpl, pace });
  assert.equal(w1.ideas.length, 10, JSON.stringify(w1.refused.slice(0, 3)));
  for (const i of w1.ideas) addIdea(st, i, T0);
  assert.equal(st.ideas.length, 10); assert.ok(st.ideas.every((i) => /^editor@blog\d+\.org$/.test(i.contact.email)));
  const w1b = await findIdeas({ product, home, files, st, now: T0 + DAY, fetchImpl, pace }); assert.equal(w1b.ideas.length, 0, "found more than the week's room");
  const w2 = await findIdeas({ product, home, files, st, now: T0 + 7 * DAY, fetchImpl, pace });
  assert.equal(w2.ideas.length, 4); assert.ok(w2.ideas.every((i) => !st.ideas.some((x) => x.domain === i.domain)), "a site was offered twice");
});

/* ───────────── 3 · the checks ───────────── */
const pg = (url, html) => readPage(url, html);
const filler = "<p>We compare OET practice tests and IELTS preparation courses for nurses and doctors who want to work abroad. </p>".repeat(30);
test("7 · SUSPICIOUS: link sellers, adult and gambling words, link farms, regulators, exam owners, user-content platforms, competitors and our own sites are refused, each with its reason", () => {
  const o = { competitors: ["oetnepal.com.np"], ownHosts: ["almiworld.com"] };
  const why = (host, html = filler, extra = {}) => suspicious(html == null ? null : pg(`https://${host}/blog/x`, `<title>t</title><h1>h</h1>${html}`), { host, ...o, ...extra });
  assert.match(why("guestposts.biz", `${filler}<p>Guest post pricing: $50 per dofollow link</p>`), /sells links or paid posts/);
  assert.match(why("bet.example", `${filler}<p>casino bonus</p>`), /adult, gambling or spam words/);
  assert.match(why("farm.example", `${filler}${Array.from({ length: 160 }, (_, k) => `<a href="https://x${k}.com/">x</a>`).join("")}`, { outbound: 160 }), /link farm/);
  assert.match(why("nmbi.ie", `${filler}<p>Search the register. Fitness to practise. Apply for registration.</p>`), /a regulator/);
  assert.match(why("www.ahpra.gov.au", null), /official body/);
  assert.match(why("pearsonpte.com", null), /exam's own owner/);
  assert.match(why("reddit.com", null), /user content/);
  assert.match(why("oetnepal.com.np", null), /competitor/);
  assert.match(why("almioet.almiworld.com", null), /our own sites/);
  assert.match(why("spammy.example", filler, { spam: 72 }), /spam score 72/);
  assert.equal(why("a-real-blog.org"), null);
});
test("8 · RELEVANCE and WHERE A LINK FITS: field words with a core word; an editorial page — never a home, pricing or contact page", () => {
  const terms = fieldTerms({ name: "AlmiOET", subject: "OET" }, { title: "OET practice", description: "", h1: "" }, "exam");
  assert.equal(relevance(pg("https://a.org/blog/x", `<title>OET tips</title>${filler}`), terms).ok, true);
  assert.equal(relevance(pg("https://b.org/blog/x", `<title>Garden roses</title>${"<p>Roses need sun, water and good soil every spring.</p>".repeat(30)}`), terms).ok, false);
  assert.equal(kindOf({ subject: "OET" }, { title: "OET preparation" }), "exam"); assert.equal(kindOf({}, { title: "SEO and AI search visibility" }), "seo");
  for (const [u, t, ok] of [["https://a.org/", "OET guide", false], ["https://a.org/pricing", "Plans", false], ["https://a.org/contact-us", "Contact", false], ["https://a.org/blog/oet-review", "OET course review", true], ["https://a.org/best-oet-apps", "8 best OET apps", true], ["https://a.org/oet-guide", "How to prepare for OET", true]])
    assert.equal(placeFor({ url: u, title: t, h1: "" }).ok, ok, u);
});
test("9 · CONTACT: only addresses the site PUBLISHES (mailto and written ones); placeholders and image names are never taken; nothing is guessed", () => {
  assert.deepEqual(emailsOn('<a href="mailto:editor@blog.org?subject=hi">mail</a> or write to team@blog.org. noreply@blog.org, you@example.com, logo@2x.png'), ["editor@blog.org", "team@blog.org"]);
  assert.deepEqual(emailsOn("<p>Contact us through the form.</p>"), []);
  /* dry run 2: a Sentry address, and another company's address on a site's page */
  assert.deepEqual(emailsOn("ce1a6e4081594e5e6d533e8e4fc66a0c@o4510320006397952.ingest.us.sentry.io"), []);
  assert.equal(mailFor(["support@apeuni.com"], "band9pte.com.au"), null, "another company's address was taken");
  assert.equal(mailFor(["support@apeuni.com", "hello@band9pte.com.au"], "band9pte.com.au"), "hello@band9pte.com.au");
  assert.equal(mailFor(["contact.oneielts@gmail.com"], "oneielts.com"), "contact.oneielts@gmail.com");
  assert.equal(mailFor([], "blog.org"), null, "an address was guessed");
});
test("9b · NEVER TWO E-MAILS TO ONE SITE across the client's products: a site another product offered is skipped by the search", async () => {
  const html = `<title>Best OET apps</title><h1>Best OET preparation apps</h1>${filler}${filler}<a href="mailto:me@blog1.org">mail</a>`;
  const fetchImpl = async (u) => (String(u).endsWith("/robots.txt") ? new Response("", { status: 404 }) : new Response(html, { status: 200, headers: { "content-type": "text/html" } }));
  const args = { product: { name: "AlmiOET", site: "https://almioet.almiworld.com", subject: "OET" }, home: { title: "OET practice" }, files: { "research-reads.json": JSON.stringify(["https://blog1.org/blog/best-oet-apps"]) }, now: T0, fetchImpl, pace: () => Promise.resolve() };
  assert.equal((await findIdeas({ ...args, st: freshLinks() })).ideas.length, 1);
  assert.equal((await findIdeas({ ...args, st: freshLinks(), skip: new Set(["blog1.org"]) })).ideas.length, 0);
});
test("10 · THE E-MAIL is checked: praise, offers, claims our page does not make, a missing page address — each refuses it", () => {
  const ours = { url: "https://almioet.almiworld.com/oet-for-nurses", title: "OET for nurses", description: "Practise the OET Writing task", text: "Practise the OET writing task with feedback." };
  const ok = { domain: "a.org", subject: "A page for your OET readers", body: `Hello, your guide covers OET writing. Our page ${ours.url} lets nurses practise that task. It may help your readers. Thank you.` };
  assert.deepEqual(emailFaults(ok, ours), []);
  assert.match(emailFaults({ ...ok, body: `${ok.body} We love your amazing blog!` }, ours).join(), /praises or boasts/);
  assert.match(emailFaults({ ...ok, body: `${ok.body} We can pay $20 for the link.` }, ours).join(), /offers something/);
  assert.match(emailFaults({ ...ok, body: `${ok.body} 95% of our students pass.` }, ours).join(), /states 95/);
  assert.match(emailFaults({ ...ok, body: ok.body.replace(ours.url, "our page") }, ours).join(), /does not name our page/);
});

/* ───────────── 4 · the same numbers everywhere; the listings; the cycle ───────────── */
test("11 · ONE set of numbers: the step's line (app and phone page) and the weekly e-mail's Links section say the same figures", () => {
  const st = freshLinks();
  for (let k = 0; k < 4; k++) addIdea(st, idea(`s${k}.org`), T0);
  st.ideas[0].state = "drafted"; st.ideas[0].draft = { id: "1" }; st.ideas[1].state = "drafted"; st.ideas[1].draft = { id: "2", gone: "2026-12-02" };
  st.listings = { producthunt: { done: true }, alternativeto: { done: false } };
  addMeasure(st, { on: "2026-11-20T00:00:00.000Z", sites: 4, links: 9, domains: ["linkedin.com"], source: "DataForSEO" });
  const m = addMeasure(st, { on: "2026-12-01T00:00:00.000Z", sites: 5, links: 11, domains: ["linkedin.com", "s0.org"], source: "DataForSEO" });
  assert.deepEqual(m.won.map((w) => w.domain), ["s0.org"]);
  const n = linksNumbers(st, { listings: 12, now: T0 }), line = linksLine(n), week = linksWeek([{ steps: [{ key: "links", data: n }] }]);
  assert.deepEqual([n.foundThisWeek, n.waitingInGmail, n.listingsDone, n.listingsTotal, n.won, n.linkingSites], [4, 1, 1, 12, 1, 5]);
  for (const t of [line, week]) for (const s of ["4 ideas found", "1 draft waiting in your Gmail", "1 of 12 listings done", "1 link won"]) assert.ok(t.includes(s), `${s} not in: ${t}`);
  const rep = weeklyReport([{ on: new Date(T0).toISOString(), usd: 0.05, steps: [{ key: "links", data: n }] }], { since: T0 - DAY, now: T0 + DAY, budget: { cap: 80, left: 70 } });
  assert.ok(rep.text.includes(week));
});
test("12 · LISTINGS: 10 to 20 places for each kind of product, each with its address; the ready text is QUOTED from the product's own home page", () => {
  for (const [k, list] of Object.entries(LISTINGS)) { assert.ok(list.length >= 10 && list.length <= 20, `${k}: ${list.length}`); for (const p of list) assert.match(p.url, /^https:\/\//); }
  const home = { url: "https://almioet.almiworld.com/", title: "AlmiOET — OET practice", description: "Practise every OET task with honest feedback. Built for nurses and doctors.", h1: "OET practice" };
  const t = listingText({ name: "AlmiOET", site: "https://almioet.almiworld.com" }, home, listingsFor("exam")[0]);
  assert.equal(t.name, "AlmiOET"); assert.ok(home.description.startsWith(t.oneLine.replace(/…$/, "")) || home.description.includes(t.oneLine)); assert.ok(t.short.startsWith(home.description));
});
test("13 · THE CYCLE: a Links step sits before the report; the search is weekly; the cost line names the AI e-mails before the cycle", () => {
  const keys = STEPS.map((s) => s.key); assert.ok(keys.indexOf("links") > keys.indexOf("engines") && keys.indexOf("links") < keys.indexOf("report"));
  const st = freshLinks(); assert.equal(searchDue(st, T0), true); st.runs.push({ on: new Date(T0).toISOString() });
  assert.equal(searchDue(st, T0 + 6 * DAY), false); assert.equal(searchDue(st, T0 + 7 * DAY), true);
  const main = readFileSync(join(ROOT, "desktop", "main.mjs"), "utf8");
  assert.match(main, /parts\.push\(\.\.\.JOBS_RUN\(\)\.links\.estimate\(id\)\)/);
  assert.match(main, /links: async \(\) => \{ CURRENT_JOB_PRODUCT = id;/);
  assert.match(main, /gmail: CONFIG\.secretsFromEnvOnly === true \? null :/, "the server's runner must never get a Gmail adapter");
});
