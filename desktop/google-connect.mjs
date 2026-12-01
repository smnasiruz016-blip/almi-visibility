/**
 * 🔴 RR-307 E1 · GOOGLE SEARCH CONSOLE, FOR REAL (owner: "option 2 never connected, yet setup went on").
 *   · SIGN-IN: the client signs in to Google HIMSELF, in his browser — Visibility opens Google's own page and never sees the password. The
 *     access asked for is READ-ONLY (webmasters.readonly). It is the installed-app flow (a loopback address on this computer, with a PKCE
 *     proof), so the answer comes back to this app only. The refresh key Google gives is kept in Windows' secure store (desktop/secrets.mjs).
 *     It needs AlmiWorld's Google sign-in client (its id in the app's settings, its secret in the secure store) — until it is set, the
 *     status says "Not connected — Connect now" and what is missing. Owner decision 21 Oct 2026: build it now, switch on later.
 *   · THE SITE: the client picks one of the sites his Google account can see; status "Connected ✓".
 *   · THE DATA: the searches (queries) of the last 3 months, read through Google's own Search Console service.
 *   · OR AN EXPORT FILE: Search Console's own download (a ZIP, or its CSV files), read by the engine's own reader
 *     (src/discovery/search-console-export.mjs) — works today, with no sign-in.
 */
import { createHash, randomBytes } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { readSearchConsoleExport } from "../src/discovery/search-console-export.mjs";

export const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
/* RR-308 D4: ONE extra permission, asked only when the client ticks "also let Visibility tell Google about my new pages": it can submit a
 * sitemap (it can also change other Search Console settings — Google offers nothing narrower; Visibility only ever submits a sitemap) */
export const SUBMIT_SCOPE = "https://www.googleapis.com/auth/webmasters";
/* 🔴 RR-382 item 1b: the client's own Merchant Center, read through the same Google sign-in, only when he ticks it (Merchant API, read only in
 * Visibility: products and their problems; Google offers no narrower scope than "content") */
export const MERCHANT_SCOPE = "https://www.googleapis.com/auth/content";
/* 🔴 RR-429: Gmail DRAFTS for the links step's outreach e-mails, asked only when the client presses "Allow Gmail drafts". Google offers no
 * drafts-only permission: gmail.compose ("manage drafts and send email") is the NARROWEST one that makes a draft. Visibility only ever
 * creates a draft and checks whether it is still there — it has NO code that sends (test/rr429-links.test.mjs scans every file for one). */
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.compose";
export const GOOGLE = Object.freeze({ auth: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", api: "https://www.googleapis.com/webmasters/v3/", inspect: "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", merchant: "https://merchantapi.googleapis.com/", gmail: "https://gmail.googleapis.com/gmail/v1/users/me/drafts" });
export const KEYS = Object.freeze({ secret: "GOOGLE_CLIENT_SECRET", refresh: "GOOGLE_REFRESH_TOKEN" });
const b64url = (b) => Buffer.from(b).toString("base64url");
/* only Google's own addresses — or, in tests, a stand-in on this computer */
const allowed = (u) => /^https:\/\/(accounts\.google\.com|oauth2\.googleapis\.com|www\.googleapis\.com|searchconsole\.googleapis\.com|merchantapi\.googleapis\.com|gmail\.googleapis\.com)\//.test(u) || /^http:\/\/127\.0\.0\.1:\d+\//.test(u);
/** the Merchant API's documented products (products_v1) → the client's products with their problems */
export function merchantIssues(products) {
  const byCode = new Map(); let disapproved = 0;
  for (const p of products ?? []) {
    if ((p.productStatus?.destinationStatuses ?? []).some((d) => (d.disapprovedCountries ?? []).length)) disapproved++;
    for (const i of p.productStatus?.itemLevelIssues ?? []) { const k = `${i.code}|${i.attribute ?? ""}`, x = byCode.get(k) ?? { code: i.code, attribute: i.attribute ?? null, severity: i.severity ?? null, description: i.description ?? null, detail: i.detail ?? null, resolution: i.resolution ?? null, documentation: i.documentation ?? null, products: [] }; x.products.push(p.productAttributes?.title ?? p.offerId ?? p.name); byCode.set(k, x); }
  }
  const rank = { DISAPPROVED: 0, DEMOTED: 1, NOT_IMPACTED: 2 };
  return { products: (products ?? []).length, disapproved, issues: [...byCode.values()].sort((a, b) => (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3) || b.products.length - a.products.length) };
}

/** A ZIP's files (Search Console's own download) — stored or deflated entries; names → text. */
export function unzip(buf) {
  const b = Buffer.from(buf), out = {};
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (b.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  let p = b.readUInt32LE(eocd + 16);
  const n = b.readUInt16LE(eocd + 10);
  for (let k = 0; k < n; k++) {
    if (b.readUInt32LE(p) !== 0x02014b50) return null;
    const method = b.readUInt16LE(p + 10), csize = b.readUInt32LE(p + 20), nlen = b.readUInt16LE(p + 28), xlen = b.readUInt16LE(p + 30), clen = b.readUInt16LE(p + 32), off = b.readUInt32LE(p + 42);
    const name = b.subarray(p + 46, p + 46 + nlen).toString("utf8");
    const lnlen = b.readUInt16LE(off + 26), lxlen = b.readUInt16LE(off + 28);
    const data = b.subarray(off + 30 + lnlen + lxlen, off + 30 + lnlen + lxlen + csize);
    if (!name.endsWith("/") && csize < 20_000_000) out[name.split("/").pop()] = method === 8 ? inflateRawSync(data).toString("utf8") : method === 0 ? data.toString("utf8") : null;
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

/** Search Console's download (a ZIP, or its CSV files by name) → the engine's export record. `exportedOn` is the day the client added it. */
export function importExport(files, { exportedOn, source }) {
  const texts = {};
  for (const f of files) {
    const raw = Buffer.from(f.base64 ?? "", "base64");
    if (/\.zip$/i.test(f.name)) Object.assign(texts, unzip(raw) ?? {});
    else texts[f.name.split(/[\\/]/).pop()] = raw.toString("utf8");
  }
  const pick = (re) => Object.entries(texts).find(([n]) => re.test(n))?.[1];
  const r = readSearchConsoleExport({ queries: pick(/^queries\.csv$/i), pages: pick(/^pages\.csv$/i), chart: pick(/^(chart|dates)\.csv$/i), links: Object.entries(texts).filter(([n]) => /links\.csv$/i.test(n)).map(([, t]) => t) }, { exportedOn, source });
  if (r.refusal) return { ok: false, why: { QUERIES_FILE_UNREADABLE: "The Queries file is missing — choose Search Console's whole download (the ZIP), or its Queries, Pages and Chart files.", PAGES_FILE_UNREADABLE: "The Pages file is missing — choose Search Console's whole download (the ZIP).", CHART_FILE_UNREADABLE: "The Chart (dates) file is missing — choose Search Console's whole download (the ZIP)." }[r.refusal] ?? "That is not a Search Console download." };
  const q = (texts[Object.keys(texts).find((n) => /^queries\.csv$/i.test(n))] ?? "").replace(/^﻿/, "").split(/\r?\n/).slice(1).filter(Boolean).map((l) => { const c = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"')); return { query: c[0], clicks: Number(c[1]) || 0, impressions: Number(c[2]) || 0 }; }).filter((x) => x.query);
  const rec = r.record;
  return { ok: true, data: { kind: "EXPORT", on: exportedOn, window: rec.window.from ? `${rec.window.from} to ${rec.window.to}` : "export", totals: rec.totals, pages: rec.pages.urls.slice(0, 500), queries: q.slice(0, 1000), record: { ...rec, pages: { ...rec.pages, urls: rec.pages.urls.slice(0, 500) } } },
    line: `Search Console export added: ${q.length} searches and ${rec.pages.rows} pages, ${rec.window.from ?? "?"} to ${rec.window.to ?? "?"}.` };
}

/**
 * The live connection. `keys` = desktop/secrets.mjs keyStore; `config` holds the client id (and, in tests only, stand-in addresses).
 * Every call returns plain words on failure; nothing is ever written but the secure store and what the caller keeps.
 */
export function googleConnect({ keys, config, fetchImpl = (u, i) => fetch(u, { ...i, signal: AbortSignal.timeout(15000) }), now = () => Date.now() }) {
  const ep = { ...GOOGLE, ...(config.googleTestEndpoints ?? {}) };
  for (const u of Object.values(ep)) if (!allowed(u)) throw new Error("Google addresses only");
  const pending = new Map(); // state → { verifier, redirect, at }
  const clientId = () => config.googleClientId ?? null;
  const ready = () => Boolean(clientId() && keys.get(KEYS.secret));
  let access = null; // { token, until } — memory only
  let lastError = null, expired = false; // RR-386 item 1
  const token = async () => {
    if (access && access.until > now() + 60000) return access.token;
    const refresh = keys.get(KEYS.refresh); if (!refresh) return null;
    const r = await fetchImpl(ep.token, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: clientId(), client_secret: keys.get(KEYS.secret), refresh_token: refresh, grant_type: "refresh_token" }) });
    /* 🔴 RR-386 item 1: Google's own reason is kept (and shown); a refresh Google no longer accepts means "not signed in" — one clear state */
    if (!r.ok) { const e = await r.json().catch(() => ({})); lastError = `Google said: ${String(e.error_description ?? e.error ?? `error ${r.status}`).slice(0, 200)} (${r.status}).`; if (e.error === "invalid_grant" || r.status === 400 || r.status === 401) expired = true; return null; }
    const j = await r.json(); access = { token: j.access_token, until: now() + (j.expires_in ?? 3600) * 1000 }; expired = false; lastError = null;
    return access.token;
  };
  const api = async (path, init = {}) => { const t = await token(); if (!t) return null; const r = await fetchImpl(`${ep.api}${path}`, { ...init, headers: { authorization: `Bearer ${t}`, "content-type": "application/json", ...(init.headers ?? {}) } }); if (!r.ok) { const e = await r.json().catch(() => ({})); lastError = `Google answered ${r.status}: ${String(e.error?.message ?? e.error ?? "no reason given").slice(0, 200)}`; if (r.status === 401) expired = true; return null; } return r.json(); };
  return Object.freeze({
    status() { return { ready: ready(), signedIn: Boolean(keys.get(KEYS.refresh)) && !expired, clientIdSet: Boolean(clientId()), lastError }; },
    /** RR-386 item 1: the real reason of the last failure (Google's own words), or null */
    lastError: () => lastError,
    /** the address of Google's own sign-in page, opened in the client's browser */
    start(redirect, { submit = false, merchant = false, gmail = false } = {}) {
      if (!ready()) return { ok: false, why: "Google sign-in is not set up in this copy of AlmiVisibility yet (AlmiWorld's Google sign-in client is missing). Meanwhile, add a Search Console export file — it works today." };
      const verifier = b64url(randomBytes(32)), state = b64url(randomBytes(16));
      pending.set(state, { verifier, redirect, at: now() });
      const u = new URL(ep.auth);
      for (const [k, v] of Object.entries({ client_id: clientId(), redirect_uri: redirect, response_type: "code", scope: [SCOPE, ...(submit ? [SUBMIT_SCOPE] : []), ...(merchant ? [MERCHANT_SCOPE] : []), ...(gmail ? [GMAIL_SCOPE] : [])].join(" "), include_granted_scopes: "true" /* RR-382: adding Merchant Center keeps what was given before */, access_type: "offline", prompt: "select_account consent", state, code_challenge: b64url(createHash("sha256").update(verifier).digest()), code_challenge_method: "S256" })) u.searchParams.set(k, v);
      return { ok: true, url: u.href };
    },
    /** Google sends the browser back here with a one-time code; it is exchanged for the read-only access, kept in the secure store */
    async finish({ code, state, error }) {
      const p = pending.get(state); pending.delete(state);
      if (error) return { ok: false, step: "consent", googleError: String(error).slice(0, 80), why: error === "access_denied" ? "You did not allow the access — nothing was connected." : `Google did not connect (Google said: ${String(error).slice(0, 80)}).` };
      if (!p || now() - p.at > 15 * 60000) return { ok: false, step: "state", why: p ? "That sign-in is older than 15 minutes — press Connect again." : "Google sent you back, but this app did not start that sign-in (the app was restarted, or another copy of it is open) — press Connect again and finish the sign-in in the same app." };
      const r = await fetchImpl(ep.token, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: clientId(), client_secret: keys.get(KEYS.secret), redirect_uri: p.redirect, grant_type: "authorization_code", code_verifier: p.verifier }) });
      /* 🔴 RR-387 B1 (owner, 7 Nov 05:52: consent accepted twice, the app stayed "Not connected" with no error): Google's OWN words, and which step */
      if (!r.ok) { const e = await r.json().catch(() => ({})); lastError = `Google said: ${String(e.error_description ?? e.error ?? `error ${r.status}`).slice(0, 200)} (${r.status}${e.error ? `, ${e.error}` : ""}).`; return { ok: false, step: "exchange", status: r.status, googleError: e.error ?? null, why: `Google did not accept the sign-in at the token step. ${lastError}${e.error === "redirect_uri_mismatch" ? " Your Google client must be of type \"Desktop app\" (it allows this app's 127.0.0.1 address)." : e.error === "invalid_client" ? " The client secret saved in AlmiVisibility is not the client's current secret: paste the new one under Google sign-in." : ""} Press Connect again.` }; }
      const j = await r.json();
      if (!j.refresh_token) return { ok: false, step: "refresh", why: "Google signed you in but gave no lasting access (no refresh token). Remove AlmiVisibility from your Google account's third-party access (myaccount.google.com → Security → Third-party access), then press Connect again." };
      const k = keys.set(KEYS.refresh, j.refresh_token); if (!k.ok) return { ok: false, step: "save", why: `The sign-in worked, but Windows' secure store did not keep it: ${k.why}` };
      expired = false; lastError = null;
      access = { token: j.access_token, until: now() + (j.expires_in ?? 3600) * 1000 };
      return { ok: true, canSubmit: String(j.scope ?? "").split(/\s+/).includes(SUBMIT_SCOPE), canMerchant: String(j.scope ?? "").split(/\s+/).includes(MERCHANT_SCOPE), canGmail: String(j.scope ?? "").split(/\s+/).includes(GMAIL_SCOPE) };
    },
    /** RR-382 item 1b: the Merchant Center accounts this sign-in may read, then one account's products with their problems (read only) */
    async merchantAccounts() {
      const t = await token(); if (!t) return { ok: false, why: "Not signed in to Google." };
      const r = await fetchImpl(`${ep.merchant}accounts/v1/accounts?pageSize=100`, { headers: { authorization: `Bearer ${t}` } }).catch(() => null);
      if (!r) return { ok: false, why: "Google did not answer." }; if (r.status === 401 || r.status === 403) return { ok: false, why: "Google refused: Merchant Center was not allowed in this sign-in. Settings → Google → Also connect Merchant Center." };
      if (!r.ok) return { ok: false, why: `Merchant Center answered with an error (${r.status}).` };
      const j = await r.json().catch(() => null); return { ok: true, accounts: (j?.accounts ?? []).map((a) => ({ id: String(a.accountId ?? String(a.name ?? "").split("/").pop()), name: a.accountName ?? a.name })) };
    },
    async merchantProducts(accountId, { max = 2000 } = {}) {
      const t = await token(); if (!t) return { ok: false, why: "Not signed in to Google." }; const out = []; let page = "";
      for (let n = 0; n < 10 && out.length < max; n++) {
        const r = await fetchImpl(`${ep.merchant}products/v1/accounts/${encodeURIComponent(accountId)}/products?pageSize=1000${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`, { headers: { authorization: `Bearer ${t}` } }).catch(() => null);
        if (!r?.ok) return out.length ? { ok: true, products: out, partial: true } : { ok: false, why: r ? (r.status === 403 ? "Google refused: this sign-in may not read that Merchant Center account." : `Merchant Center answered with an error (${r.status}).`) : "Google did not answer." };
        const j = await r.json().catch(() => null); out.push(...(j?.products ?? [])); page = j?.nextPageToken ?? ""; if (!page) break;
      }
      return { ok: true, products: out.slice(0, max) };
    },
    /** RR-308 D4: after publishing, tell Google the sitemap's address — only with the extra permission the client gave */
    async submitSitemap(siteUrl, sitemapUrl) {
      const t = await token(); if (!t) return { ok: false, why: "Not signed in to Google." };
      const r = await fetchImpl(`${ep.api}sites/${encodeURIComponent(siteUrl)}/sitemaps/${encodeURIComponent(sitemapUrl)}`, { method: "PUT", headers: { authorization: `Bearer ${t}` } });
      return r.ok ? { ok: true } : { ok: false, why: r.status === 403 ? "Google refused: the permission to submit a sitemap was not given — connect Google again and tick \"also tell Google about my new pages\"." : `Google answered with an error (${r.status}).` };
    },
    async sites() { const j = await api("sites"); return j ? (j.siteEntry ?? []).filter((s) => s.permissionLevel !== "siteUnverifiedUser").map((s) => s.siteUrl) : null; },
    /** the searches of the last 3 months (Search Console's data is a few days old) */
    async queries(siteUrl) {
      const d = (n) => new Date(now() - n * 86400000).toISOString().slice(0, 10);
      const j = await api(`sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, { method: "POST", body: JSON.stringify({ startDate: d(93), endDate: d(3), dimensions: ["query"], rowLimit: 1000 }) });
      if (!j) return null;
      /* RR-320 D · the same searches by the COUNTRY of the person searching (Search Console's own country dimension, ISO alpha-3) — which
       * countries ask which questions; a failed second request leaves it out, never the searches */
      const c = await api(`sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, { method: "POST", body: JSON.stringify({ startDate: d(93), endDate: d(3), dimensions: ["query", "country"], rowLimit: 5000 }) }).catch(() => null);
      return { kind: "CONNECTED", on: d(0), window: `${d(93)} to ${d(3)}`, queries: (j.rows ?? []).map((r) => ({ query: r.keys[0], clicks: r.clicks, impressions: r.impressions })), ...(c ? { byCountry: (c.rows ?? []).map((r) => ({ query: r.keys[0], country: r.keys[1], clicks: r.clicks, impressions: r.impressions })) } : {}), site: siteUrl };
    },
    /**
     * RR-318 D1 · RANK TRACKING from Search Console's own data (free): each of the last `weeks` weeks (Search Console's data is a few days
     * old), every search phrase with the page Google showed, its clicks, impressions and AVERAGE position — Google's own figure, never ours.
     */
    /* ONE request for the whole window (each day, phrase and page), put into weeks here: a week's position is Google's daily average
     * positions weighted by that day's impressions (RR-318 proof: 8 weekly requests gave nothing where the searches were older) */
    async performance(siteUrl, { weeks = 13 } = {}) {
      const d = (n) => new Date(now() - n * 86400000).toISOString().slice(0, 10);
      const j = await api(`sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, { method: "POST", body: JSON.stringify({ startDate: d(3 + 7 * weeks - 1), endDate: d(3), dimensions: ["date", "query", "page"], rowLimit: 25000, type: "web" }) });
      if (!j) return null;
      const out = Array.from({ length: weeks }, (_, k) => ({ from: d(3 + 7 * k + 6), to: d(3 + 7 * k), rows: new Map() }));
      const end = Date.parse(`${d(3)}T00:00:00Z`);
      for (const r of j.rows ?? []) {
        const k = Math.floor((end - Date.parse(`${r.keys[0]}T00:00:00Z`)) / (7 * 86400000)); if (!(k >= 0 && k < weeks)) continue;
        const key = `${r.keys[1]}\u0000${r.keys[2]}`, x = out[k].rows.get(key) ?? { query: r.keys[1], page: r.keys[2], clicks: 0, impressions: 0, weighted: 0 };
        x.clicks += r.clicks; x.impressions += r.impressions; x.weighted += r.position * Math.max(1, r.impressions); x.n = (x.n ?? 0) + Math.max(1, r.impressions);
        out[k].rows.set(key, x);
      }
      return { kind: "PERFORMANCE", on: d(0), site: siteUrl, weeks: out.reverse().map((w) => ({ from: w.from, to: w.to, rows: [...w.rows.values()].map(({ weighted, n, ...x }) => ({ ...x, position: Math.round((weighted / n) * 10) / 10 })) })) };
    },
    /** RR-322 C3 · Google's own index state of one page (URL Inspection, read-only; one request per page, Google's daily limit applies) */
    async inspect(siteUrl, pageUrl) {
      const t = await token(); if (!t) return null;
      const r = await fetchImpl(ep.inspect, { method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" }, body: JSON.stringify({ inspectionUrl: pageUrl, siteUrl }) }).catch(() => null);
      return r?.ok ? r.json() : null;
    },
    /** the made pages' own rows (page, clicks, impressions, position) over the last 3 months — for "improve before expand" */
    async pageRows(siteUrl) {
      const d = (n) => new Date(now() - n * 86400000).toISOString().slice(0, 10);
      const j = await api(`sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, { method: "POST", body: JSON.stringify({ startDate: d(93), endDate: d(3), dimensions: ["page"], rowLimit: 5000 }) });
      return j ? (j.rows ?? []).map((r) => ({ page: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: r.position })) : null;
    },
    /** RR-379 items 4 + 5: one Search Analytics read with the caller's own dimensions and dates (rank tracking per country, CTR before/after). → rows or null */
    async analytics(siteUrl, { startDate, endDate, dimensions = ["query"], rowLimit = 5000, filters = null }) {
      const j = await api(`sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, { method: "POST", body: JSON.stringify({ startDate, endDate, dimensions, rowLimit, type: "web", ...(filters ? { dimensionFilterGroups: [{ filters }] } : {}) }) });
      return j ? (j.rows ?? []).map((r) => ({ keys: r.keys, clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position })) : null;
    },
    /** RR-429 · ONE Gmail DRAFT in the client's own Gmail (raw = desktop/links-autopilot.mjs draftRaw). It is a draft: nothing is sent. */
    async createDraft(raw) {
      const t = await token(); if (!t) return { ok: false, why: "Not signed in to Google." };
      const r = await fetchImpl(ep.gmail, { method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" }, body: JSON.stringify({ message: { raw } }) }).catch(() => null);
      if (!r) return { ok: false, why: "Gmail did not answer." };
      if (r.ok) { const j = await r.json().catch(() => ({})); return j.id ? { ok: true, id: String(j.id) } : { ok: false, why: "Gmail answered without a draft id." }; }
      const e = await r.json().catch(() => ({})), m = String(e.error?.message ?? "");
      return { ok: false, status: r.status, why: /has not been used|is disabled|SERVICE_DISABLED/i.test(m) ? "The Gmail API is not switched on in AlmiWorld's Google project: Google Cloud Console → APIs & Services → Library → Gmail API → Enable, then press Put the e-mails in my Gmail drafts again." : r.status === 403 || r.status === 401 ? "Google refused: Gmail drafts were not allowed in this sign-in — press Allow Gmail drafts and tick it on Google's page." : `Gmail answered with an error (${r.status}): ${m.slice(0, 160)}` };
    },
    /** is the draft still in Gmail? true / false (sent or deleted by the client) / null (not known) */
    async draftExists(id) {
      const t = await token(); if (!t) return null;
      const r = await fetchImpl(`${ep.gmail}/${encodeURIComponent(id)}?format=minimal`, { headers: { authorization: `Bearer ${t}` } }).catch(() => null);
      return r ? (r.ok ? true : r.status === 404 ? false : null) : null;
    },
    signOut() { keys.remove(KEYS.refresh); access = null; },
  });
}
