/**
 * RR-496 · THE APP'S OWN CONNECTIONS OUT: posting, replying, sending, Google Business Profile, WordPress redirects, Pinterest trends, the app
 * stores' consoles and Apple Ads (owner, 22 Dec 2026: "NOTHING is parked. EVERY feature must work").
 *   SOC-01 / INT-04  posting to LinkedIn, X, a Facebook Page, Instagram and Pinterest, now or at a time the client approved
 *   SOC-12           one inbox: comments on YouTube, the Facebook Page and Instagram, each answered from the app
 *   LOC-03 / INT-07  Google Business Profile: the client's own locations, reviews, calls/clicks/directions
 *   LOC-04           a Business Profile post, written in the app, published on the profile
 *   LOC-06           the profile's name, phone, site and address set from the app's one record; Google's own duplicate mark shown
 *   LOC-08 / BL-07   e-mail through the client's own Gmail; SMS through the client's own Twilio account
 *   WEB-18           redirect rules put on the client's WordPress site (the Redirection plugin's own REST API)
 *   SOC-07           Pinterest's own trending words (Pinterest API v5 trends)
 *   ASO-08           App Store Connect sales (its API, a key the client makes) and Google Play installs (the console's own report bucket)
 *   ASO-01           Apple's own search-term figures from the client's Apple Ads account (impressions per search term)
 * RULES
 *   · The client signs in HIMSELF on each network's own page (installed-app OAuth on a loopback address, PKCE where the network has it).
 *     A token lives only in Windows' secure store (desktop/secrets.mjs), under OUT_<NETWORK>_TOKEN; it is never shown, logged or returned.
 *   · A request goes only to the network's own host (HOSTS). Tests point the hosts at a local stand-in through config.outTestBase, nothing else.
 *   · Every text is checked against the network's own limit BEFORE it is sent (LIMITS); a refusal says which limit, and nothing is sent.
 *   · Nothing is sent without the client's own press, or a post the client approved for a time (queue). A 429 stops the run and keeps the rest.
 */
import { createHash, createSign, randomBytes } from "node:crypto";
import { gunzipSync } from "node:zlib";

export const GRAPH_VERSION = "v24.0"; // Meta's Graph API version; Meta keeps a version about two years
export const LINKEDIN_VERSION = "202511"; // LinkedIn's dated REST version (YYYYMM)
export const PROVIDERS = Object.freeze({
  linkedin: Object.freeze({ name: "LinkedIn", auth: "https://www.linkedin.com/oauth/v2/authorization", token: "https://www.linkedin.com/oauth/v2/accessToken", scopes: ["openid", "profile", "w_member_social"], pkce: false, sep: " " }),
  x: Object.freeze({ name: "X", auth: "https://x.com/i/oauth2/authorize", token: "https://api.x.com/2/oauth2/token", scopes: ["tweet.read", "tweet.write", "users.read", "offline.access"], pkce: true, basic: true, sep: " " }),
  meta: Object.freeze({ name: "Facebook and Instagram", auth: `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`, token: `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`, scopes: ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "pages_manage_engagement", "instagram_basic", "instagram_content_publish", "instagram_manage_comments", "business_management"], pkce: false, sep: "," }),
  pinterest: Object.freeze({ name: "Pinterest", auth: "https://www.pinterest.com/oauth/", token: "https://api.pinterest.com/v5/oauth/token", scopes: ["boards:read", "pins:read", "pins:write", "user_accounts:read"], pkce: false, basic: true, sep: "," }),
  google: Object.freeze({ name: "Google (Business Profile, Gmail, YouTube comments, Play reports)", auth: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", scopes: ["https://www.googleapis.com/auth/business.manage", "https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/youtube.force-ssl", "https://www.googleapis.com/auth/devstorage.read_only", "https://www.googleapis.com/auth/analytics.readonly"], pkce: true, sep: " ", extra: { access_type: "offline", prompt: "consent", include_granted_scopes: "true" } }),
});
/* every host a request may go to, per connection */
export const HOSTS = Object.freeze({
  linkedin: ["https://api.linkedin.com", "https://www.linkedin.com"], x: ["https://api.x.com"], meta: ["https://graph.facebook.com"], pinterest: ["https://api.pinterest.com"],
  google: ["https://oauth2.googleapis.com", "https://mybusinessaccountmanagement.googleapis.com", "https://mybusinessbusinessinformation.googleapis.com", "https://mybusiness.googleapis.com", "https://businessprofileperformance.googleapis.com", "https://gmail.googleapis.com", "https://www.googleapis.com", "https://storage.googleapis.com", "https://analyticsdata.googleapis.com"],
  twilio: ["https://api.twilio.com"], appstore: ["https://api.appstoreconnect.apple.com"], appleads: ["https://appleid.apple.com", "https://api.searchads.apple.com"],
});
/* each network's own limits (their API documentation), checked before anything is sent */
export const LIMITS = Object.freeze({
  x: { text: 280, url: 23 }, linkedin: { text: 3000 }, facebook: { text: 63206 }, instagram: { text: 2200, tags: 30, image: true }, pinterest: { title: 100, text: 800, image: true, board: true },
  gbp: { text: 1500, noPhone: true }, sms: { text: 1600 }, email: { subject: 200, perDay: 100 }, reply: { youtube: 10000, facebook: 8000, instagram: 2200 }, perRun: 25,
});
export const NETWORKS = Object.freeze(["linkedin", "x", "facebook", "instagram", "pinterest", "gbp"]);
export const networkOf = (n) => (n === "facebook" || n === "instagram" ? "meta" : n === "gbp" ? "google" : n);
export const tokenName = (p) => `OUT_${String(p).toUpperCase()}_TOKEN`;
export const SECRET = Object.freeze({ linkedin: "OUT_LINKEDIN_SECRET", x: "OUT_X_SECRET", meta: "OUT_META_SECRET", pinterest: "OUT_PINTEREST_SECRET", google: "GOOGLE_CLIENT_SECRET", twilio: "OUT_TWILIO_TOKEN", appstore: "OUT_APPSTORE_KEY", appleads: "OUT_APPLEADS_KEY" });
const b64url = (b) => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
/* a .p8 key is kept as base64 (the secure store takes no spaces or lines) */
export const pemOf = (v) => (v && !String(v).startsWith("-----") ? Buffer.from(String(v), "base64").toString("utf8") : v);

/** X counts a link as 23 characters, whatever its length */
export const xLength = (t) => String(t ?? "").replace(/https?:\/\/\S+/g, "x".repeat(LIMITS.x.url)).length;
const PHONE = /(?:\+?\d[\d ()./-]{7,}\d)/;
/** a post against its network's limits → null when it may be sent, or the reason in plain words */
export function postProblem(network, p = {}) {
  const t = String(p.text ?? "");
  if (!NETWORKS.includes(network)) return "That network is not one the app posts to.";
  if (!t.trim() && network !== "pinterest") return "The post has no text.";
  if (network === "x" && xLength(t) > LIMITS.x.text) return `X allows ${LIMITS.x.text} characters (a link counts as ${LIMITS.x.url}); this post has ${xLength(t)}.`;
  if (network === "linkedin" && t.length > LIMITS.linkedin.text) return `LinkedIn allows ${LIMITS.linkedin.text} characters; this post has ${t.length}.`;
  if (network === "facebook" && t.length > LIMITS.facebook.text) return `Facebook allows ${LIMITS.facebook.text} characters; this post has ${t.length}.`;
  if (network === "instagram") { if (!/^https:\/\/\S+\.(?:jpe?g)(?:\?\S*)?$/i.test(String(p.image ?? ""))) return "Instagram posts need a picture: give the https address of a JPEG image."; if (t.length > LIMITS.instagram.text) return `Instagram allows ${LIMITS.instagram.text} characters in a caption; this one has ${t.length}.`; const tags = (t.match(/#[\p{L}\p{N}_]+/gu) ?? []).length; if (tags > LIMITS.instagram.tags) return `Instagram allows ${LIMITS.instagram.tags} hashtags; this caption has ${tags}.`; }
  if (network === "pinterest") { if (!clean(p.title)) return "A pin needs a title."; if (clean(p.title).length > LIMITS.pinterest.title) return `Pinterest allows ${LIMITS.pinterest.title} characters in a pin title; this one has ${clean(p.title).length}.`; if (t.length > LIMITS.pinterest.text) return `Pinterest allows ${LIMITS.pinterest.text} characters in a pin description; this one has ${t.length}.`; if (!/^https:\/\//.test(String(p.image ?? ""))) return "A pin needs a picture: give the https address of an image."; if (!clean(p.board)) return "Choose the board the pin goes on."; }
  if (network === "gbp") { if (t.length > LIMITS.gbp.text) return `Google allows ${LIMITS.gbp.text} characters in a Business Profile post; this one has ${t.length}.`; if (PHONE.test(t)) return "Google refuses Business Profile posts that contain a phone number: take it out (the profile shows the phone already)."; }
  if (p.link && !/^https?:\/\//.test(String(p.link))) return "The link must start with https://.";
  return null;
}
export const smsProblem = (to, body) => (!/^\+[1-9]\d{7,14}$/.test(String(to ?? "")) ? `"${String(to ?? "").slice(0, 20)}" is not a phone number in international form (like +447700900123).` : String(body ?? "").length > LIMITS.sms.text ? `An SMS may have ${LIMITS.sms.text} characters; this one has ${String(body).length}.` : !String(body ?? "").trim() ? "The message is empty." : null);
export const emailProblem = (to, subject, body) => (!/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(String(to ?? "")) ? `"${String(to ?? "").slice(0, 60)}" is not an e-mail address.` : clean(subject).length > LIMITS.email.subject ? `The subject is longer than ${LIMITS.email.subject} characters.` : !clean(subject) || !String(body ?? "").trim() ? "The e-mail needs a subject and a text." : /[\r\n]/.test(String(subject)) ? "The subject must be one line." : null);
/** one RFC 822 message, as Gmail's API wants it (base64url) */
export function rawEmail({ to, subject, body, from = "me" }) { const enc = (s) => `=?UTF-8?B?${Buffer.from(s).toString("base64")}?=`; return b64url([`To: ${to}`, ...(from !== "me" ? [`From: ${from}`] : []), `Subject: ${enc(clean(subject))}`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", Buffer.from(String(body)).toString("base64")].join("\r\n")); }
/** a JWT signed with an Apple .p8 key (ES256), for App Store Connect or Apple Ads */
export function es256Jwt({ kid, payload, privateKey }) { const head = b64url(JSON.stringify({ alg: "ES256", kid, typ: "JWT" })), body = b64url(JSON.stringify(payload)), s = createSign("SHA256"); s.update(`${head}.${body}`); return `${head}.${body}.${b64url(s.sign({ key: privateKey, dsaEncoding: "ieee-p1363" }))}`; }
/** App Store Connect's sales report (a gzip of tab-separated rows) → units per app */
export function salesUnits(buf) { let t; try { t = gunzipSync(buf).toString("utf8"); } catch { t = Buffer.from(buf).toString("utf8"); } const [h, ...rows] = t.split(/\r?\n/).filter(Boolean).map((l) => l.split("\t")), at = (n) => (h ?? []).indexOf(n), u = at("Units"), title = at("Title"), id = at("Apple Identifier"), type = at("Product Type Identifier"), by = new Map(); if (u < 0) return []; for (const r of rows) { const k = r[id] ?? r[title]; const x = by.get(k) ?? { app: r[title], id: r[id], units: 0, downloads: 0 }; x.units += Number(r[u]) || 0; if (/^(1|1F|1T|F1)$/.test(String(r[type] ?? ""))) x.downloads += Number(r[u]) || 0; by.set(k, x); } return [...by.values()].sort((a, b) => b.units - a.units); }
/** Google Play's installs report (a CSV in UTF-16) → one row per day */
export function playInstalls(buf) { const b = Buffer.from(buf), t = (b[0] === 0xff && b[1] === 0xfe ? b.subarray(2).toString("utf16le") : b.toString("utf8")).replace(/^\uFEFF/, ""); const [h, ...rows] = t.split(/\r?\n/).filter(Boolean).map((l) => l.split(",")), at = (re) => (h ?? []).findIndex((x) => re.test(x)), d = at(/^Date$/i), daily = at(/Daily User Installs|Daily Device Installs/i), total = at(/Total User Installs|Active Device Installs/i); if (d < 0) return []; return rows.map((r) => ({ on: r[d], installs: Number(r[daily]) || 0, total: total >= 0 ? Number(r[total]) || 0 : null })); }
/** Apple Ads' search-term report → rows: the search term, Apple's impressions and taps */
export function searchTerms(j) { return (j?.data?.reportingDataResponse?.row ?? []).map((r) => ({ term: r.metadata?.searchTermText ?? null, impressions: Number(r.total?.impressions ?? 0), taps: Number(r.total?.taps ?? 0), source: r.metadata?.searchTermSource ?? null })).filter((r) => r.term).sort((a, b) => b.impressions - a.impressions); }
/** Pinterest's trends answer → rows */
export const trendRows = (j) => (j?.trends ?? []).map((t) => ({ keyword: t.keyword, week: t.pct_growth_wow ?? null, month: t.pct_growth_mom ?? null, year: t.pct_growth_yoy ?? null }));
/** Business Profile: a location's facts → the app's own record compared with it */
export function profileDiff(loc, want) { const have = { name: clean(loc?.title), phone: clean(loc?.phoneNumbers?.primaryPhone), site: clean(loc?.websiteUri).replace(/\/$/, ""), address: clean([...(loc?.storefrontAddress?.addressLines ?? []), loc?.storefrontAddress?.locality, loc?.storefrontAddress?.postalCode].filter(Boolean).join(", ")) }; const digits = (s) => String(s ?? "").replace(/\D/g, "").slice(-9); return ["name", "phone", "site", "address"].map((k) => ({ what: k, google: have[k] || null, yours: clean(want?.[k]).replace(/\/$/, "") || null, same: !clean(want?.[k]) || (k === "phone" ? digits(have[k]) === digits(want[k]) : have[k].toLowerCase() === clean(want[k]).replace(/\/$/, "").toLowerCase()) })); }
export const PROFILE_MASK = Object.freeze({ name: "title", phone: "phoneNumbers", site: "websiteUri" });

export function outApi({ keys, config = {}, fetchImpl = (u, i) => fetch(u, { ...i, signal: AbortSignal.timeout(30000) }), now = () => Date.now() }) {
  const test = config.outTestBase ?? null; // a local stand-in, tests only
  const at = (u) => (test ? String(u).replace(/^https:\/\/[^/]+/, test) : u);
  const may = (p, u) => (test ? String(u).startsWith(test) : (HOSTS[p] ?? []).some((h) => String(u).startsWith(`${h}/`) || String(u) === h));
  const pending = new Map();
  const clientId = (p) => (p === "google" ? config.googleClientId : config.outClients?.[p]) ?? null;
  const saved = (p) => { try { return JSON.parse(keys.get(tokenName(p)) ?? "null"); } catch { return null; } };
  const call = async (p, url, init = {}) => {
    const u = at(url); if (!may(p, u)) throw new Error(`${p}: not its own address`);
    let r; try { r = await fetchImpl(u, init); } catch { return { ok: false, status: 0, why: `${PROVIDERS[p]?.name ?? p} did not answer.` }; }
    const type = r.headers?.get?.("content-type") ?? "", body = /json/.test(type) ? await r.json().catch(() => null) : Buffer.from(await r.arrayBuffer().catch(() => new ArrayBuffer(0)));
    if (r.status === 429) return { ok: false, status: 429, rate: true, wait: Number(r.headers?.get?.("retry-after")) || null, why: `${PROVIDERS[p]?.name ?? p} says too many requests for now${r.headers?.get?.("retry-after") ? ` (wait ${r.headers.get("retry-after")} seconds)` : ""}; the rest waits for the next run.` };
    if (r.status === 401 || r.status === 403) return { ok: false, status: r.status, why: `${PROVIDERS[p]?.name ?? p} refused (${r.status}): ${clean(body?.error?.message ?? body?.message ?? body?.detail ?? body?.error_description ?? body?.error ?? "sign in again")}`.slice(0, 300) };
    if (!r.ok) return { ok: false, status: r.status, why: `${PROVIDERS[p]?.name ?? p} answered ${r.status}: ${clean(body?.error?.message ?? body?.message ?? body?.detail ?? body?.errors?.[0]?.message ?? "no reason given")}`.slice(0, 300) };
    return { ok: true, status: r.status, body, headers: r.headers };
  };
  /* the access for one connection: the saved token, refreshed when it is near its end */
  async function access(p) {
    const t = saved(p); if (!t?.a) return null;
    if (!t.u || t.u > now() + 60000) return t.a;
    if (!t.r) return null;
    const P = PROVIDERS[p], form = { grant_type: "refresh_token", refresh_token: t.r, ...(P.basic ? {} : { client_id: clientId(p), client_secret: keys.get(SECRET[p]) ?? "" }) };
    const r = await call(p, P.token, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...(P.basic ? { authorization: `Basic ${Buffer.from(`${clientId(p)}:${keys.get(SECRET[p]) ?? ""}`).toString("base64")}` } : {}) }, body: new URLSearchParams(form) });
    if (!r.ok) return null;
    keep(p, r.body, t.r); return r.body.access_token;
  }
  const keep = (p, j, oldRefresh = null) => keys.set(tokenName(p), JSON.stringify({ a: j.access_token, r: j.refresh_token ?? oldRefresh ?? null, u: j.expires_in ? now() + Number(j.expires_in) * 1000 : null, s: j.scope ?? null }));
  const auth = async (p) => { const a = await access(p); return a ? { authorization: `Bearer ${a}` } : null; };
  const notIn = (p) => ({ ok: false, signin: p, why: `Not connected to ${PROVIDERS[p]?.name ?? p}: Settings → Connections → ${PROVIDERS[p]?.name ?? p} → Connect.` });
  const json = (h, b) => ({ method: "POST", headers: { ...h, "content-type": "application/json" }, body: JSON.stringify(b) });

  const api = {
    status() { return Object.fromEntries([...Object.keys(PROVIDERS).map((p) => [p, { name: PROVIDERS[p].name, clientSet: Boolean(clientId(p) && (PROVIDERS[p].pkce && !PROVIDERS[p].basic ? true : keys.get(SECRET[p]))), connected: Boolean(saved(p)?.a) }]), ["twilio", { name: "Twilio (SMS)", connected: Boolean(config.outTwilio?.sid && keys.get(SECRET.twilio)) }], ["appstore", { name: "App Store Connect", connected: Boolean(config.outAppStore?.issuer && config.outAppStore?.kid && keys.get(SECRET.appstore)) }], ["appleads", { name: "Apple Ads", connected: Boolean(config.outAppleAds?.clientId && config.outAppleAds?.teamId && config.outAppleAds?.kid && config.outAppleAds?.orgId && keys.get(SECRET.appleads)) }]]); },
    /** the network's own sign-in page, opened in the client's browser */
    start(p, redirect) {
      const P = PROVIDERS[p]; if (!P) return { ok: false, why: "No such connection." };
      if (!clientId(p)) return { ok: false, why: `${P.name}: AlmiWorld's app for ${P.name} is not set in this copy yet (Settings → Connections → ${P.name} → app id).` };
      const verifier = b64url(randomBytes(32)), state = b64url(randomBytes(16)); pending.set(state, { p, verifier, redirect, at: now() });
      const u = new URL(P.auth), q = { response_type: "code", client_id: clientId(p), redirect_uri: redirect, scope: P.scopes.join(P.sep), state, ...(P.pkce ? { code_challenge: b64url(createHash("sha256").update(verifier).digest()), code_challenge_method: "S256" } : {}), ...(P.extra ?? {}) };
      for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
      return { ok: true, url: u.href };
    },
    async finish({ code, state, error }) {
      const s = pending.get(state); pending.delete(state);
      if (error) return { ok: false, why: error === "access_denied" ? "You did not allow the access: nothing was connected." : `The network did not connect (it said: ${String(error).slice(0, 80)}).` };
      if (!s || now() - s.at > 15 * 60000) return { ok: false, why: "That sign-in was not started here, or is older than 15 minutes: press Connect again." };
      const P = PROVIDERS[s.p], form = { grant_type: "authorization_code", code, redirect_uri: s.redirect, ...(P.pkce ? { code_verifier: s.verifier } : {}), ...(P.basic ? {} : { client_id: clientId(s.p), client_secret: keys.get(SECRET[s.p]) ?? "" }) };
      const r = await call(s.p, P.token, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...(P.basic ? { authorization: `Basic ${Buffer.from(`${clientId(s.p)}:${keys.get(SECRET[s.p]) ?? ""}`).toString("base64")}` } : {}) }, body: new URLSearchParams(form) });
      if (!r.ok || !r.body?.access_token) return { ok: false, why: r.why ?? `${P.name} gave no access.` };
      let j = r.body;
      /* Meta: the short user token becomes the long one (about 60 days); the Page tokens read from it do not end */
      if (s.p === "meta") { const l = await call("meta", `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token?${new URLSearchParams({ grant_type: "fb_exchange_token", client_id: clientId("meta"), client_secret: keys.get(SECRET.meta) ?? "", fb_exchange_token: j.access_token })}`); if (l.ok && l.body?.access_token) j = l.body; }
      const k = keep(s.p, j); if (!k.ok) return { ok: false, why: `Signed in, but Windows' secure store did not keep it: ${k.why}` };
      return { ok: true, connection: s.p };
    },
    signOut(p) { keys.remove(tokenName(p)); return { ok: true }; },

    /* ── SOC-01 / INT-04 / LOC-04: one post on one network ── */
    async post(network, p = {}) {
      const no = postProblem(network, p); if (no) return { ok: false, limit: true, why: no };
      const conn = networkOf(network), h = await auth(conn); if (!h) return notIn(conn);
      if (network === "x") { const r = await call("x", "https://api.x.com/2/tweets", json(h, { text: p.text })); return r.ok ? { ok: true, id: r.body?.data?.id, url: r.body?.data?.id ? `https://x.com/i/web/status/${r.body.data.id}` : null } : r; }
      if (network === "linkedin") {
        const me = await call("linkedin", "https://api.linkedin.com/v2/userinfo", { headers: h }); if (!me.ok) return me;
        const r = await call("linkedin", "https://api.linkedin.com/rest/posts", json({ ...h, "LinkedIn-Version": LINKEDIN_VERSION, "X-Restli-Protocol-Version": "2.0.0" }, { author: `urn:li:person:${me.body.sub}`, commentary: p.text, visibility: "PUBLIC", distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] }, lifecycleState: "PUBLISHED", isReshareDisabledByAuthor: false }));
        const id = r.ok ? r.headers?.get?.("x-restli-id") ?? null : null; return r.ok ? { ok: true, id, url: id ? `https://www.linkedin.com/feed/update/${id}/` : null } : r;
      }
      if (network === "facebook" || network === "instagram") {
        const page = await api.page(p.page); if (!page.ok) return page;
        if (network === "facebook") { const r = await call("meta", `https://graph.facebook.com/${GRAPH_VERSION}/${page.id}/feed`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ message: p.text, ...(p.link ? { link: p.link } : {}), access_token: page.token }) }); return r.ok ? { ok: true, id: r.body?.id, url: r.body?.id ? `https://www.facebook.com/${r.body.id}` : null } : r; }
        if (!page.ig) return { ok: false, why: "That Facebook Page has no Instagram professional account linked (Instagram → Settings → Account type, then link it to the Page)." };
        const c = await call("meta", `https://graph.facebook.com/${GRAPH_VERSION}/${page.ig}/media`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ image_url: p.image, caption: p.text, access_token: page.token }) }); if (!c.ok) return c;
        const r = await call("meta", `https://graph.facebook.com/${GRAPH_VERSION}/${page.ig}/media_publish`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ creation_id: c.body.id, access_token: page.token }) }); return r.ok ? { ok: true, id: r.body?.id, url: null } : r;
      }
      if (network === "pinterest") { const r = await call("pinterest", "https://api.pinterest.com/v5/pins", json(h, { board_id: p.board, title: clean(p.title), description: p.text ?? "", ...(p.link ? { link: p.link } : {}), alt_text: clean(p.alt ?? p.title).slice(0, 500), media_source: { source_type: "image_url", url: p.image } })); return r.ok ? { ok: true, id: r.body?.id, url: r.body?.id ? `https://www.pinterest.com/pin/${r.body.id}/` : null } : r; }
      if (network === "gbp") { const loc = p.location ?? config.outGbpLocation ?? null; if (!loc) return { ok: false, why: "Choose your Business Profile location first (Local SEO → Business Profile → Read my profile)." }; const r = await call("google", `https://mybusiness.googleapis.com/v4/${loc}/localPosts`, json(h, { languageCode: p.language ?? "en", summary: p.text, topicType: "STANDARD", ...(p.link ? { callToAction: { actionType: "LEARN_MORE", url: p.link } } : {}), ...(p.image ? { media: [{ mediaFormat: "PHOTO", sourceUrl: p.image }] } : {}) })); return r.ok ? { ok: true, id: r.body?.name, url: r.body?.searchUrl ?? null } : r; }
      return { ok: false, why: "That network is not one the app posts to." };
    },
    /** the client's Facebook Page (first, or the one named) with its Page token and its linked Instagram account */
    async page(want = null) {
      const h = await auth("meta"); if (!h) return notIn("meta");
      const r = await call("meta", `https://graph.facebook.com/${GRAPH_VERSION}/me/accounts?fields=id,name,access_token,instagram_business_account&limit=50`, { headers: h }); if (!r.ok) return r;
      const list = r.body?.data ?? [], pg = list.find((x) => !want || x.id === String(want) || x.name === want) ?? null;
      return pg ? { ok: true, id: pg.id, name: pg.name, token: pg.access_token, ig: pg.instagram_business_account?.id ?? null, pages: list.map((x) => ({ id: x.id, name: x.name })) } : { ok: false, why: list.length ? `No Page "${want}" in your account.` : "Your Facebook account manages no Page (posting goes to a Page)." };
    },

    /* ── SOC-12: the comments waiting for an answer, and one answer ── */
    async inbox({ youtubeChannel = null, max = 20 } = {}) {
      const out = [], said = [];
      const g = await auth("google");
      if (g && youtubeChannel) { const r = await call("google", `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&allThreadsRelatedToChannelId=${encodeURIComponent(youtubeChannel)}&order=time&maxResults=${Math.min(100, max)}`, { headers: g }); if (r.ok) for (const t of r.body?.items ?? []) { const c = t.snippet?.topLevelComment?.snippet ?? {}; if ((t.snippet?.totalReplyCount ?? 0) === 0) out.push({ network: "youtube", id: t.snippet?.topLevelComment?.id ?? t.id, who: c.authorDisplayName ?? null, text: clean(c.textOriginal ?? c.textDisplay), on: String(c.publishedAt ?? "").slice(0, 10), where: c.videoId ? `https://www.youtube.com/watch?v=${c.videoId}` : null }); } else said.push(`YouTube: ${r.why}`); } else if (!g) said.push("YouTube: not connected.");
      const pg = await api.page();
      if (pg.ok) {
        const f = await call("meta", `https://graph.facebook.com/${GRAPH_VERSION}/${pg.id}/feed?fields=id,permalink_url,comments.limit(25){id,message,from,created_time,comment_count}&limit=10&access_token=${encodeURIComponent(pg.token)}`); if (f.ok) for (const post of f.body?.data ?? []) for (const c of post.comments?.data ?? []) if (!c.comment_count && c.from?.id !== pg.id) out.push({ network: "facebook", id: c.id, who: c.from?.name ?? null, text: clean(c.message), on: String(c.created_time ?? "").slice(0, 10), where: post.permalink_url ?? null }); else if (!f.ok) said.push(`Facebook: ${f.why}`);
        if (pg.ig) { const m = await call("meta", `https://graph.facebook.com/${GRAPH_VERSION}/${pg.ig}/media?fields=id,permalink,comments.limit(25){id,text,username,timestamp,replies{id}}&limit=10&access_token=${encodeURIComponent(pg.token)}`); if (m.ok) for (const media of m.body?.data ?? []) for (const c of media.comments?.data ?? []) if (!(c.replies?.data ?? []).length) out.push({ network: "instagram", id: c.id, who: c.username ?? null, text: clean(c.text), on: String(c.timestamp ?? "").slice(0, 10), where: media.permalink ?? null }); else said.push(`Instagram: ${m.why}`); }
      } else said.push(`Facebook and Instagram: ${pg.why}`);
      return { ok: out.length > 0 || said.length < 3, items: out.slice(0, 100), said };
    },
    async reply(network, commentId, text) {
      const t = String(text ?? "").trim(), lim = LIMITS.reply[network]; if (!lim) return { ok: false, why: "That network's comments are not in the inbox." }; if (!t) return { ok: false, why: "The answer is empty." }; if (t.length > lim) return { ok: false, limit: true, why: `${network} allows ${lim} characters in an answer; this one has ${t.length}.` };
      if (network === "youtube") { const h = await auth("google"); if (!h) return notIn("google"); const r = await call("google", "https://www.googleapis.com/youtube/v3/comments?part=snippet", json(h, { snippet: { parentId: commentId, textOriginal: t } })); return r.ok ? { ok: true, id: r.body?.id } : r; }
      const pg = await api.page(); if (!pg.ok) return pg;
      const r = await call("meta", `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(commentId)}/${network === "instagram" ? "replies" : "comments"}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ message: t, access_token: pg.token }) }); return r.ok ? { ok: true, id: r.body?.id } : r;
    },

    /* ── LOC-03 / INT-07 / LOC-06: Google Business Profile ── */
    async gbpLocations() {
      const h = await auth("google"); if (!h) return notIn("google");
      const a = await call("google", "https://mybusinessaccountmanagement.googleapis.com/v1/accounts", { headers: h }); if (!a.ok) return a;
      const out = []; for (const acc of (a.body?.accounts ?? []).slice(0, 5)) { const l = await call("google", `https://mybusinessbusinessinformation.googleapis.com/v1/${acc.name}/locations?readMask=name,title,phoneNumbers,storefrontAddress,websiteUri,categories,profile,regularHours,metadata&pageSize=100`, { headers: h }); if (!l.ok) return l; for (const x of l.body?.locations ?? []) out.push({ account: acc.name, ...x, path: `${acc.name}/${x.name}` }); }
      return { ok: true, locations: out };
    },
    async gbpReviews(path) { const h = await auth("google"); if (!h) return notIn("google"); const r = await call("google", `https://mybusiness.googleapis.com/v4/${path}/reviews?pageSize=50`, { headers: h }); return r.ok ? { ok: true, average: r.body?.averageRating ?? null, total: r.body?.totalReviewCount ?? 0, reviews: (r.body?.reviews ?? []).map((v) => ({ id: v.reviewId, name: v.name, stars: { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 }[v.starRating] ?? null, text: clean(v.comment), on: String(v.createTime ?? "").slice(0, 10), answered: Boolean(v.reviewReply) })) } : r; },
    async gbpAnswer(reviewName, text) { const t = String(text ?? "").trim(); if (!t || t.length > 4096) return { ok: false, why: "An answer has 1 to 4,096 characters." }; const h = await auth("google"); if (!h) return notIn("google"); const r = await call("google", `https://mybusiness.googleapis.com/v4/${reviewName}/reply`, { method: "PUT", headers: { ...h, "content-type": "application/json" }, body: JSON.stringify({ comment: t }) }); return r.ok ? { ok: true } : r; },
    async gbpNumbers(location, { from, to }) {
      const h = await auth("google"); if (!h) return notIn("google");
      const q = new URLSearchParams(); for (const m of ["BUSINESS_IMPRESSIONS_DESKTOP_MAPS", "BUSINESS_IMPRESSIONS_MOBILE_MAPS", "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH", "CALL_CLICKS", "WEBSITE_CLICKS", "BUSINESS_DIRECTION_REQUESTS"]) q.append("dailyMetrics", m);
      const [fy, fm, fd] = from.split("-"), [ty, tm, td] = to.split("-"); for (const [k, v] of Object.entries({ "dailyRange.start_date.year": fy, "dailyRange.start_date.month": +fm, "dailyRange.start_date.day": +fd, "dailyRange.end_date.year": ty, "dailyRange.end_date.month": +tm, "dailyRange.end_date.day": +td })) q.set(k, v);
      const r = await call("google", `https://businessprofileperformance.googleapis.com/v1/${String(location).replace(/^accounts\/[^/]+\//, "")}:fetchMultiDailyMetricsTimeSeries?${q}`, { headers: h }); if (!r.ok) return r;
      const sum = {}; for (const s of r.body?.multiDailyMetricTimeSeries ?? []) for (const d of s.dailyMetricTimeSeries ?? []) sum[d.dailyMetric] = (sum[d.dailyMetric] ?? 0) + (d.timeSeries?.datedValues ?? []).reduce((t, v) => t + Number(v.value ?? 0), 0);
      return { ok: true, from, to, views: ["BUSINESS_IMPRESSIONS_DESKTOP_MAPS", "BUSINESS_IMPRESSIONS_MOBILE_MAPS", "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH"].reduce((t, k) => t + (sum[k] ?? 0), 0), calls: sum.CALL_CLICKS ?? 0, site: sum.WEBSITE_CLICKS ?? 0, directions: sum.BUSINESS_DIRECTION_REQUESTS ?? 0 };
    },
    /** LOC-06: the profile's own name, phone and site set from the app's record (the client pressed "Make Google match") */
    async gbpMatch(locationName, want) {
      const fix = {}, mask = []; if (want.name) { fix.title = clean(want.name); mask.push("title"); } if (want.phone) { fix.phoneNumbers = { primaryPhone: clean(want.phone) }; mask.push("phoneNumbers"); } if (want.site) { fix.websiteUri = clean(want.site); mask.push("websiteUri"); }
      if (!mask.length) return { ok: false, why: "Nothing to change." }; const h = await auth("google"); if (!h) return notIn("google");
      const r = await call("google", `https://mybusinessbusinessinformation.googleapis.com/v1/${String(locationName).replace(/^accounts\/[^/]+\//, "")}?updateMask=${mask.join(",")}`, { method: "PATCH", headers: { ...h, "content-type": "application/json" }, body: JSON.stringify(fix) }); return r.ok ? { ok: true, changed: mask } : r;
    },

    /* ── LOC-08 / BL-07: sending ── */
    async email({ to, subject, body }) { const no = emailProblem(to, subject, body); if (no) return { ok: false, limit: true, why: no }; const h = await auth("google"); if (!h) return notIn("google"); const r = await call("google", "https://gmail.googleapis.com/gmail/v1/users/me/messages/send", json(h, { raw: rawEmail({ to, subject, body }) })); return r.ok ? { ok: true, id: r.body?.id } : r; },
    async sms({ to, body }) {
      const no = smsProblem(to, body); if (no) return { ok: false, limit: true, why: no };
      const t = config.outTwilio ?? {}, secret = keys.get(SECRET.twilio); if (!t.sid || !secret || !t.from) return { ok: false, signin: "twilio", why: "Not connected to Twilio: Settings → Connections → Twilio (account id, phone number, and the auth token)." };
      const r = await call("twilio", `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(t.sid)}/Messages.json`, { method: "POST", headers: { authorization: `Basic ${Buffer.from(`${t.sid}:${secret}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ To: to, From: t.from, Body: body }) }); return r.ok ? { ok: true, id: r.body?.sid, state: r.body?.status ?? null } : r;
    },

    /* ── SOC-07: Pinterest's own trending words ── */
    async pinTrends({ region = "US", kind = "growing", interests = [], limit = 50 } = {}) {
      if (!/^(US|CA|GB\+IE|DE|FR|ES|IT|AU\+NZ|BR|MX|AR|CO|CL|JP|IN|NL|AT|PT|SE|BE|CH|DK|NO|FI|PL|IE|NZ)$/.test(region)) return { ok: false, why: "Pinterest gives trends for its own regions only (for example US, GB+IE, DE)." };
      if (!/^(growing|monthly|yearly|seasonal)$/.test(kind)) return { ok: false, why: "Choose growing, monthly, yearly or seasonal." };
      const h = await auth("pinterest"); if (!h) return notIn("pinterest"); const q = new URLSearchParams({ limit: String(Math.min(50, limit)) }); if (interests.length) q.set("interests", interests.join(","));
      const r = await call("pinterest", `https://api.pinterest.com/v5/trends/keywords/${encodeURIComponent(region)}/top/${kind}?${q}`, { headers: h }); return r.ok ? { ok: true, region, kind, rows: trendRows(r.body) } : r;
    },

    /* ── WEB-18: a redirect put on the client's WordPress site (the Redirection plugin's REST API, an application password) ── */
    async wpRedirect({ site, user, password, from, to, code = 301 }) {
      let o; try { o = new URL(site); } catch { return { ok: false, why: "Give your WordPress site's address." }; } if (o.protocol !== "https:" && !test) return { ok: false, why: "Your WordPress site must be on https to send it a password." };
      if (!/^\/[^\s]*$/.test(String(from ?? "")) || !/^(?:\/|https?:\/\/)\S*$/.test(String(to ?? ""))) return { ok: false, why: "A redirect goes from an address on your site (/old-page) to a page (/new-page or https://…)." };
      const url = `${test ?? o.origin}${o.pathname.replace(/\/$/, "")}/wp-json/redirection/v1/redirect`;
      let r; try { r = await fetchImpl(url, { method: "POST", headers: { authorization: `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`, "content-type": "application/json" }, body: JSON.stringify({ url: from, match_url: from, match_type: "url", action_type: "url", action_code: Number(code), action_data: { url: to }, group_id: 1, regex: false, status: "enabled" }) }); } catch { return { ok: false, why: "Your WordPress site did not answer." }; }
      if (r.status === 404) return { ok: false, why: "Your site has no Redirection plugin (WordPress → Plugins → Add new → \"Redirection\", by John Godley, free), or its REST API is off." };
      if (r.status === 401 || r.status === 403) return { ok: false, why: "WordPress refused the user or the application password (Users → Profile → Application passwords)." };
      if (!r.ok) return { ok: false, why: `WordPress answered ${r.status}.` };
      return { ok: true };
    },

    /* ── INT-05: Google Analytics 4, read with the client's own sign-in: sessions per landing page and source, as the same rows as its export file ── */
    async ga4Csv({ property, from, to }) {
      if (!/^\d{6,12}$/.test(String(property ?? ""))) return { ok: false, why: "Give your Google Analytics property id (Admin → Property details: a number like 312345678)." };
      const h = await auth("google"); if (!h) return notIn("google");
      const r = await call("google", `https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`, json(h, { dateRanges: [{ startDate: from, endDate: to }], dimensions: [{ name: "landingPagePlusQueryString" }, { name: "sessionSource" }], metrics: [{ name: "sessions" }], limit: 10000 })); if (!r.ok) return r;
      const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`, rows = (r.body?.rows ?? []).map((x) => [q(x.dimensionValues?.[0]?.value), q(x.dimensionValues?.[1]?.value), String(Number(x.metricValues?.[0]?.value ?? 0))].join(","));
      return { ok: true, from, to, csv: ["Landing page,Session source,Sessions", ...rows].join("\n"), rows: rows.length };
    },
    /* ── ASO-08: the stores' own consoles ── */
    async appStoreSales({ vendor, day }) {
      const c = config.outAppStore ?? {}, key = pemOf(keys.get(SECRET.appstore)); if (!c.issuer || !c.kid || !key) return { ok: false, signin: "appstore", why: "Not connected to App Store Connect: Settings → Connections → App Store Connect (issuer id, key id and the .p8 key)." };
      const t = Math.floor(now() / 1000), jwt = es256Jwt({ kid: c.kid, payload: { iss: c.issuer, iat: t, exp: t + 1100, aud: "appstoreconnect-v1" }, privateKey: key });
      const q = new URLSearchParams({ "filter[frequency]": "DAILY", "filter[reportType]": "SALES", "filter[reportSubType]": "SUMMARY", "filter[vendorNumber]": String(vendor ?? c.vendor ?? ""), "filter[reportDate]": day, "filter[version]": "1_1" });
      const r = await call("appstore", `https://api.appstoreconnect.apple.com/v1/salesReports?${q}`, { headers: { authorization: `Bearer ${jwt}`, accept: "application/a-gzip" } }); return r.ok ? { ok: true, day, apps: salesUnits(r.body) } : r;
    },
    async playInstalls({ bucket, pkg, month }) {
      if (!/^pubsite_prod_[\w-]+$/.test(String(bucket ?? ""))) return { ok: false, why: "Give your Play Console's report bucket (Play Console → Download reports → Statistics → Copy Cloud Storage URI: pubsite_prod_…)." };
      if (!/^[a-z][\w.]+$/i.test(String(pkg ?? "")) || !/^\d{6}$/.test(String(month ?? ""))) return { ok: false, why: "Give the app's package name and a month as YYYYMM." };
      const h = await auth("google"); if (!h) return notIn("google");
      const name = `stats/installs/installs_${pkg}_${month}_overview.csv`, r = await call("google", `https://storage.googleapis.com/storage/v1/b/${bucket}/o/${encodeURIComponent(name)}?alt=media`, { headers: h }); return r.ok ? { ok: true, pkg, month, days: playInstalls(r.body) } : r;
    },
    /* ── ASO-01: Apple's own figures, from the client's Apple Ads account (impressions per search term of a running campaign) ── */
    async appleTerms({ campaign, from, to }) {
      const c = config.outAppleAds ?? {}, key = pemOf(keys.get(SECRET.appleads)); if (!c.clientId || !c.teamId || !c.kid || !c.orgId || !key) return { ok: false, signin: "appleads", why: "Not connected to Apple Ads: Settings → Connections → Apple Ads (client id, team id, key id, organisation id and the private key)." };
      const t = Math.floor(now() / 1000), secret = es256Jwt({ kid: c.kid, payload: { sub: c.clientId, aud: "https://appleid.apple.com", iat: t, exp: t + 86400 * 180, iss: c.teamId }, privateKey: key });
      const tok = await call("appleads", "https://appleid.apple.com/auth/oauth2/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "client_credentials", client_id: c.clientId, client_secret: secret, scope: "searchadsorg" }) }); if (!tok.ok) return tok;
      const r = await call("appleads", `https://api.searchads.apple.com/api/v5/reports/campaigns/${encodeURIComponent(campaign)}/searchterms`, json({ authorization: `Bearer ${tok.body.access_token}`, "X-AP-Context": `orgId=${c.orgId}` }, { startTime: from, endTime: to, selector: { orderBy: [{ field: "impressions", sortOrder: "DESCENDING" }], pagination: { offset: 0, limit: 1000 } }, timeZone: "UTC", returnRecordsWithNoMetrics: false, returnRowTotals: true, returnGrandTotals: false }));
      return r.ok ? { ok: true, from, to, rows: searchTerms(r.body) } : r;
    },
  };
  return Object.freeze(api);
}
