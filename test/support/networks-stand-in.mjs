/**
 * RR-496 · ONE STAND-IN FOR THE NETWORKS THE APP POSTS TO AND READS FROM, with each network's OWN limits and answers (their API documentation):
 * X 280 characters (a link counts 23) and a 429 with retry-after once its window is used; LinkedIn 3000 and its version headers; Instagram a JPEG
 * and 2200 characters; Pinterest a title of 100 and a description of 800; Google Business Profile 1500 and no phone number; Twilio 1600 and
 * E.164; Gmail a base64url RFC 822 message; Redirection's REST route; App Store Connect's gzip report; Play's UTF-16 CSV; Apple Ads' token and
 * X-AP-Context. Every call is recorded (path, headers, body) so a test sees exactly what the app sent. Nothing here is real or reaches the web.
 */
import http from "node:http";
import { gzipSync } from "node:zlib";

export const TOKEN = "stand-in-access-token";
export async function networksStandIn({ xWindow = 50 } = {}) {
  const calls = [], state = { x: 0, xWindow };
  const server = http.createServer(async (req, res) => {
    let raw = ""; for await (const c of req) raw += c; const u = new URL(req.url, "http://x"), p = u.pathname, h = req.headers;
    let body = raw; try { body = /json/.test(h["content-type"] ?? "") ? JSON.parse(raw) : /urlencoded/.test(h["content-type"] ?? "") ? Object.fromEntries(new URLSearchParams(raw)) : raw; } catch { /* as is */ }
    calls.push({ method: req.method, path: p, query: Object.fromEntries(u.searchParams), headers: h, body });
    const j = (s, o, extra = {}) => { res.writeHead(s, { "content-type": "application/json", ...extra }); res.end(JSON.stringify(o)); };
    const bearer = h.authorization === `Bearer ${TOKEN}`, pageTok = (body?.access_token ?? u.searchParams.get("access_token")) === "page-token";
    /* token endpoints */
    if (/\/(oauth\/v2\/accessToken|2\/oauth2\/token|oauth\/access_token|v5\/oauth\/token|token)$/.test(p) && req.method !== "GET" || /\/oauth\/access_token$/.test(p)) {
      if ((body?.grant_type ?? u.searchParams.get("grant_type")) === "fb_exchange_token") return j(200, { access_token: TOKEN, token_type: "bearer", expires_in: 5184000 });
      if (body?.grant_type === "authorization_code" && body.code === "good-code") return j(200, { access_token: TOKEN, refresh_token: "stand-in-refresh", expires_in: 3600, scope: "granted" });
      if (body?.grant_type === "refresh_token" && body.refresh_token === "stand-in-refresh") return j(200, { access_token: TOKEN, expires_in: 3600 });
      if (body?.grant_type === "client_credentials" && body.scope === "searchadsorg" && String(body.client_secret).split(".").length === 3) return j(200, { access_token: TOKEN, expires_in: 3600 });
      return j(400, { error: "invalid_grant", error_description: "Bad code" });
    }
    if (p.startsWith("/wp-json/redirection/v1/redirect")) { if (h.authorization !== `Basic ${Buffer.from("editor:app pass word").toString("base64")}`) return j(401, { code: "rest_forbidden" }); if (!body?.url || !body.action_data?.url) return j(400, { code: "redirect_invalid" }); return j(200, { items: [{ id: 1, url: body.url }] }); }
    if (p.startsWith("/wp-json/")) return j(404, { code: "rest_no_route" });
    const jwt = /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(h.authorization ?? "") && p === "/v1/salesReports"; /* App Store Connect: the app's own ES256 token, verified by the test */
    if (!bearer && !pageTok && !jwt && !/Messages\.json$/.test(p)) return j(401, { error: { message: "Invalid OAuth access token." } });
    /* X */
    if (p === "/2/tweets") { if (state.x >= state.xWindow) return j(429, { title: "Too Many Requests", detail: "Too Many Requests" }, { "retry-after": "900" }); const len = String(body.text ?? "").replace(/https?:\/\/\S+/g, "x".repeat(23)).length; if (len > 280) return j(403, { detail: "You are not allowed to create a Tweet with more than 280 characters" }); state.x++; return j(201, { data: { id: `17${state.x}`, text: body.text } }); }
    /* LinkedIn */
    if (p === "/v2/userinfo") return j(200, { sub: "abc123", name: "Stand In" });
    if (p === "/rest/posts") { if (!/^\d{6}$/.test(h["linkedin-version"] ?? "") || h["x-restli-protocol-version"] !== "2.0.0") return j(426, { message: "A version header is needed" }); if (String(body.commentary ?? "").length > 3000) return j(422, { message: "commentary too long" }); res.writeHead(201, { "x-restli-id": "urn:li:share:7001" }); return res.end(); }
    /* Meta */
    if (/\/me\/accounts$/.test(p)) return j(200, { data: [{ id: "555", name: "Bettys Page", access_token: "page-token", instagram_business_account: { id: "1784" } }] });
    if (/\/555\/feed$/.test(p) && req.method === "POST") { if (!pageTok) return j(403, { error: { message: "page token needed" } }); return j(200, { id: "555_9001" }); }
    if (/\/555\/feed$/.test(p)) return j(200, { data: [{ id: "555_1", permalink_url: "https://www.facebook.com/555/posts/1", comments: { data: [{ id: "c1", message: "Open on Sunday?", from: { id: "9", name: "Ann" }, created_time: "2026-12-20T10:00:00+0000", comment_count: 0 }, { id: "c2", message: "Thanks!", from: { id: "555", name: "Bettys Page" }, comment_count: 0 }] } }] });
    if (/\/1784\/media$/.test(p) && req.method === "POST") { if (!/\.jpe?g/i.test(body.image_url ?? "")) return j(400, { error: { message: "Only photos in JPEG format are supported." } }); if (String(body.caption ?? "").length > 2200) return j(400, { error: { message: "The caption is too long" } }); return j(200, { id: "container-1" }); }
    if (/\/1784\/media_publish$/.test(p)) return body.creation_id === "container-1" ? j(200, { id: "ig-media-1" }) : j(400, { error: { message: "bad container" } });
    if (/\/1784\/media$/.test(p)) return j(200, { data: [{ id: "m1", permalink: "https://www.instagram.com/p/x/", comments: { data: [{ id: "ic1", text: "Price?", username: "bob", timestamp: "2026-12-21T09:00:00+0000" }] } }] });
    if (/\/(c1|ic1)\/(comments|replies)$/.test(p)) return j(200, { id: "reply-1" });
    /* Pinterest */
    if (p === "/v5/pins") { if (String(body.title ?? "").length > 100) return j(400, { message: "Title too long" }); if (String(body.description ?? "").length > 800) return j(400, { message: "Description too long" }); if (!body.board_id || !body.media_source?.url) return j(400, { message: "board_id and media_source are required" }); return j(201, { id: "9988" }); }
    if (/^\/v5\/trends\/keywords\/[^/]+\/top\/(growing|monthly|yearly|seasonal)$/.test(p)) return j(200, { trends: [{ keyword: "afternoon tea", pct_growth_wow: 12, pct_growth_mom: 40, pct_growth_yoy: 85 }, { keyword: "christmas cake", pct_growth_wow: 30, pct_growth_mom: 210, pct_growth_yoy: 15 }] });
    /* Google Business Profile */
    if (p === "/v1/accounts") return j(200, { accounts: [{ name: "accounts/1", accountName: "Bettys" }] });
    if (p === "/v1/accounts/1/locations") return j(200, { locations: [{ name: "locations/22", title: "Bettys Harrogate", phoneNumbers: { primaryPhone: "01423 814070" }, websiteUri: "https://www.bettys.co.uk/", storefrontAddress: { addressLines: ["1 Parliament Street"], locality: "Harrogate", postalCode: "HG1 2QU" }, metadata: { duplicateLocation: null, hasVoiceOfMerchant: true } }] });
    if (p === "/v4/accounts/1/locations/22/reviews") return j(200, { averageRating: 4.6, totalReviewCount: 2, reviews: [{ reviewId: "r1", name: "accounts/1/locations/22/reviews/r1", starRating: "FIVE", comment: "Lovely tea", createTime: "2026-12-01T10:00:00Z" }, { reviewId: "r2", name: "accounts/1/locations/22/reviews/r2", starRating: "TWO", comment: "Queue was long", createTime: "2026-12-02T10:00:00Z", reviewReply: { comment: "Sorry" } }] });
    if (p === "/v4/accounts/1/locations/22/reviews/r1/reply" && req.method === "PUT") return j(200, { comment: body.comment });
    if (p === "/v4/accounts/1/locations/22/localPosts") { if (String(body.summary ?? "").length > 1500) return j(400, { error: { message: "summary too long" } }); if (/\d[\d ]{7,}\d/.test(body.summary ?? "")) return j(400, { error: { message: "Phone numbers are not allowed in posts" } }); return j(200, { name: "accounts/1/locations/22/localPosts/77", searchUrl: "https://local.google.com/place?id=1&use=posts&lpsid=77" }); }
    if (p === "/v1/locations/22:fetchMultiDailyMetricsTimeSeries") { const m = u.searchParams.getAll("dailyMetrics"); return j(200, { multiDailyMetricTimeSeries: [{ dailyMetricTimeSeries: m.map((x, i) => ({ dailyMetric: x, timeSeries: { datedValues: [{ value: String(10 * (i + 1)) }, { value: String(i + 1) }] } })) }] }); }
    if (p === "/v1/locations/22" && req.method === "PATCH") return j(200, { name: "locations/22", ...body });
    /* Google Analytics 4 */
    if (/^\/v1beta\/properties\/\d+:runReport$/.test(p)) return j(200, { rows: [{ dimensionValues: [{ value: "/oet-for-nurses" }, { value: "chatgpt.com" }], metricValues: [{ value: "7" }] }, { dimensionValues: [{ value: "/oet-for-nurses" }, { value: "google" }], metricValues: [{ value: "93" }] }, { dimensionValues: [{ value: "/pricing" }, { value: "(direct)" }], metricValues: [{ value: "20" }] }] });
    /* YouTube */
    if (p === "/youtube/v3/commentThreads") return j(200, { items: [{ id: "t1", snippet: { totalReplyCount: 0, topLevelComment: { id: "yc1", snippet: { authorDisplayName: "Cara", textOriginal: "Is the book out?", publishedAt: "2026-12-19T00:00:00Z", videoId: "vid1" } } } }, { id: "t2", snippet: { totalReplyCount: 1, topLevelComment: { id: "yc2", snippet: { textOriginal: "answered" } } } }] });
    if (p === "/youtube/v3/comments" && req.method === "POST") return String(body.snippet?.textOriginal ?? "").length > 10000 ? j(400, { error: { message: "too long" } }) : j(200, { id: "yreply-1" });
    /* Gmail */
    if (p === "/gmail/v1/users/me/messages/send") { if (!/^[A-Za-z0-9_-]+$/.test(body.raw ?? "")) return j(400, { error: { message: "Invalid raw" } }); return j(200, { id: "gm-1", labelIds: ["SENT"] }); }
    /* Twilio */
    if (/^\/2010-04-01\/Accounts\/AC\w+\/Messages\.json$/.test(p)) { if (h.authorization !== `Basic ${Buffer.from("AC123:twilio-token").toString("base64")}`) return j(401, { code: 20003, message: "Authenticate" }); if (String(body.Body ?? "").length > 1600) return j(400, { code: 21617, message: "The concatenated message body exceeds the 1600 character limit." }); if (!/^\+[1-9]\d{7,14}$/.test(body.To ?? "")) return j(400, { code: 21211, message: "Invalid 'To' Phone Number" }); return j(201, { sid: "SM1", status: "queued" }); }
    /* App Store Connect */
    if (p === "/v1/salesReports") { res.writeHead(200, { "content-type": "application/a-gzip" }); return res.end(gzipSync("Provider\tTitle\tApple Identifier\tProduct Type Identifier\tUnits\nAPPLE\tAlmiOET\t6700000001\t1F\t12\nAPPLE\tAlmiOET\t6700000001\t7F\t3\n")); }
    /* Google Play report bucket */
    if (/^\/storage\/v1\/b\/pubsite_prod_rev_1\/o\//.test(p)) { res.writeHead(200, { "content-type": "application/octet-stream" }); return res.end(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Date,Package Name,Daily User Installs,Total User Installs\n2026-12-01,com.almi.oet,4,120\n2026-12-02,com.almi.oet,6,126\n", "utf16le")])); }
    /* Apple Ads */
    if (/^\/api\/v5\/reports\/campaigns\/\d+\/searchterms$/.test(p)) { if (h["x-ap-context"] !== "orgId=4455") return j(403, { error: { errors: [{ message: "orgId needed" }] } }); return j(200, { data: { reportingDataResponse: { row: [{ metadata: { searchTermText: "oet practice", searchTermSource: "AUTO" }, total: { impressions: 940, taps: 51 } }, { metadata: { searchTermText: "oet test", searchTermSource: "TARGETED" }, total: { impressions: 2210, taps: 80 } }] } } }); }
    return j(404, { error: { message: `stand-in: no route ${req.method} ${p}` } });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${server.address().port}`, calls, state, close: () => new Promise((r) => server.close(r)) };
}
