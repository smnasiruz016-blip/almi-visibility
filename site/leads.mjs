/**
 * 🔴 LEADS, THE FREE-TEST LOG AND THE PRIVATE ADMIN (RR-300 B; RR-302 owner decisions 2 and 4).
 *   · RR-302 decision 2 (the owner chose option 2): the free-test RESULT shows to everyone; the email is OPTIONAL and is asked only for the
 *     full report; a SEPARATE, UNTICKED box asks for marketing emails. A lead is stored ONLY when an email is given — with the marketing
 *     answer as given (yes only when that box was ticked; never assumed). The score is the same either way.
 *   · Every free test is logged (the tested site, its score, the date) — never the visitor's address.
 *   · All of it lives in Visibility's OWN database — Neon, reached by the connection string in the environment variable named
 *     VISIBILITY_SITE_DATABASE_URL (never printed, logged or hashed). With no such variable a LOCAL file store is used (local runs and tests
 *     only) and the live store is DEFERRED, named. Lead emails never leave Visibility's own database.
 *   · RR-302 decision 4 — the admin "like every other AlmiWorld product" (almi-oet src/lib/founder.ts + src/lib/auth.ts): an EMAIL on the
 *     admin allow-list (the founder's address always; more in the variable named ADMIN_EMAILS) AND its password (checked against a scrypt hash
 *     in the variable named SITE_ADMIN_PASSWORD_HASH — almi-oet hashes with bcrypt, a package this engine does not have; the method is the
 *     same: a stored hash, never the password); a random session token kept only as a hash, in an HttpOnly cookie; failed logins limited;
 *     never indexed. No hash configured → the admin is OFF (it never opens without a password).
 */
import { scryptSync, timingSafeEqual, randomBytes, createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export const KEY_NAMES = Object.freeze({ database: "VISIBILITY_SITE_DATABASE_URL", adminHash: "SITE_ADMIN_PASSWORD_HASH", adminEmails: "ADMIN_EMAILS" });
/** almi-oet src/lib/founder.ts: the canonical founder address is always an admin */
export const FOUNDER_EMAIL = "almiworld@almiworld.com";
export const PRIVACY_LINE = "Your email is used only to send your full report — and, only if you tick the box, news about AlmiVisibility. We never sell it. Ask us any time and we delete it.";
export const MARKETING_LINE = "Yes, also send me news and tips about AlmiVisibility (optional).";
const EMAIL = /^[^\s@<>"]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

/**
 * The visitor's optional email with the test. No email → no lead (ok, nothing stored). An email that does not look right → refused.
 * The marketing answer is YES only when the box was ticked (exactly true).
 */
export function checkLead({ email, marketing, testedUrl, score = null }) {
  const e = typeof email === "string" ? email.trim() : "";
  if (e === "") return { ok: true, lead: null };
  if (e.length > 254 || !EMAIL.test(e)) return { ok: false, why: "That email address does not look right. Leave it empty to see your result without one." };
  /* RR-303 B: every lead carries its own unsubscribe token (random; the link in every email) */
  return { ok: true, lead: Object.freeze({ email: e.toLowerCase(), marketing: marketing === true, consentText: PRIVACY_LINE, testedUrl: typeof testedUrl === "string" ? testedUrl.slice(0, 500) : null, score: Number.isFinite(score) ? score : null, at: new Date().toISOString(), unsubToken: randomBytes(18).toString("base64url"), unsubscribed: false }) };
}
/** One free test as logged: the site, its score (null when nothing could be measured), the pages read, the date. No visitor address. */
export const testRecord = (r) => Object.freeze({ site: String(r.url).slice(0, 500), score: Number.isFinite(r.score) ? r.score : null, pages: r.pagesRead, at: r.testedOn });

/**
 * RR-305 B3 · the admin sessions, the failed-login counts and the daily free-test limit live in the STORE, never in one process's memory:
 * on Vercel every instance reads the same database. Sessions are kept by the token's hash; a person is a hash of their address with that
 * DAY's random salt (old days' salts are deleted, so nothing links days). `load`/`save` hold the state (a file locally; memory only where
 * there is no store at all — named as NOT CONNECTED).
 */
const DAY_MS = 86400000;
export function stateCounters({ load, save }) {
  const fresh = () => ({ sessions: {}, hits: {}, salts: {}, ...load() });
  const pruneHits = (s, at) => { for (const [k, a] of Object.entries(s.hits)) { const kept = a.filter((t) => t > at - 2 * DAY_MS); if (kept.length) s.hits[k] = kept; else delete s.hits[k]; } };
  return Object.freeze({
    async sessionSet(hash, rec) { const s = fresh(); for (const [k, v] of Object.entries(s.sessions)) if (v.until < Date.now()) delete s.sessions[k]; s.sessions[hash] = rec; save(s); },
    async sessionGet(hash) { return fresh().sessions[hash] ?? null; },
    async sessionDelete(hash) { const s = fresh(); delete s.sessions[hash]; save(s); },
    async hitsSince(key, since) { return (fresh().hits[key] ?? []).filter((t) => t >= since).length; },
    async hitAdd(key, at) { const s = fresh(); pruneHits(s, at); (s.hits[key] ??= []).push(at); save(s); },
    async limitTake(key, limit, at) { const s = fresh(); pruneHits(s, at); const n = (s.hits[key] ?? []).length; if (n >= limit) return { ok: false, used: n }; (s.hits[key] ??= []).push(at); save(s); return { ok: true, used: n + 1 }; },
    async daySalt(day) { const s = fresh(); s.salts[day] ??= randomBytes(16).toString("hex"); for (const d of Object.keys(s.salts)) if (d < day) delete s.salts[d]; save(s); return s.salts[day]; },
  });
}
export const memoryCounters = () => { let m = {}; return stateCounters({ load: () => m, save: (s) => { m = s; } }); };

/* RR-414 · the admin panel's fields on a licence: who it belongs to and the free-licence record (who granted it, when, why; each change
 * logged), when it started and when the app last checked it. A write that does not carry one of them keeps the stored value. */
export const PANEL_FIELDS = Object.freeze(["email", "grantedBy", "grantedAt", "reason", "startedAt", "lastSeen", "log"]);
export function keepPanelFields(prev, next) { const out = { ...next }; for (const f of PANEL_FIELDS) if ((out[f] === undefined || out[f] === null) && prev?.[f] !== undefined && prev?.[f] !== null) out[f] = prev[f]; return out; }

/** A local file store (local runs and tests only). */
export function fileSiteStore(dir) {
  mkdirSync(dir, { recursive: true });
  const read = (n) => (existsSync(join(dir, n)) ? JSON.parse(readFileSync(join(dir, n), "utf8")) : []);
  const write = (n, a) => { writeFileSync(join(dir, `${n}.tmp`), JSON.stringify(a, null, 1)); renameSync(join(dir, `${n}.tmp`), join(dir, n)); };
  return Object.freeze({
    kind: "LOCAL_FILE (live store DEFERRED)",
    ...stateCounters({ load: () => { const s = read("counters.json"); return Array.isArray(s) ? {} : s; }, save: (s) => write("counters.json", s) }),
    async addLead(lead) { const a = read("leads.json"); if (!a.some((x) => x.email === lead.email && x.testedUrl === lead.testedUrl)) a.push(lead); write("leads.json", a); return true; },
    async listLeads() { return read("leads.json").sort((a, b) => String(b.at).localeCompare(String(a.at))); },
    async addTest(t) { const a = read("tests.json"); a.push(t); write("tests.json", a); return true; },
    async addVisit({ day, path }) { const a = read("visits.json"), r = a.find((x) => x.day === day && x.path === path); if (r) r.n++; else a.push({ day, path, n: 1 }); write("visits.json", a); return true; },
    async listVisits({ since = "2000-01-01" } = {}) { return read("visits.json").filter((r) => r.day >= since); },
    async listTests() { return read("tests.json").sort((a, b) => String(b.at).localeCompare(String(a.at))); },
    /* RR-303 B: unsubscribe by token — marketing NO, nothing more is sent */
    async unsubscribe(token) { const a = read("leads.json"); let n = 0; for (const l of a) if (token && l.unsubToken === token) { l.marketing = false; l.unsubscribed = true; n++; } write("leads.json", a); return n > 0; },
    async markEmailed(email, testedUrl, sent) { const a = read("leads.json"); for (const l of a) if (l.email === email && l.testedUrl === testedUrl) l.reportEmailed = sent; write("leads.json", a); },
    /* RR-303 A: the licences (accounts) and the checkout sessions that name their licence key */
    async accounts() { const a = read("accounts.json"); return Array.isArray(a) ? {} : a; },
    /* RR-414: a Stripe event rewrites a licence from its own fields only — what the admin panel and the licence check recorded is kept */
    async saveAccounts(acc) { const old = read("accounts.json"), prev = Array.isArray(old) ? {} : old; const out = {}; for (const [k, v] of Object.entries(acc)) out[k] = keepPanelFields(prev[k], v); write("accounts.json", out); },
    async touchLicence(account, at) { const a = read("accounts.json"); if (!Array.isArray(a) && a[account]) { a[account] = { ...a[account], lastSeen: at }; write("accounts.json", a); } },
    async addCheckout(c) { const a = read("checkouts.json"); a.push(c); write("checkouts.json", a); },
    async checkout(sessionId) { return read("checkouts.json").find((c) => c.sessionId === sessionId) ?? null; },
  });
}

const VISITS_TABLE = "CREATE TABLE IF NOT EXISTS visibility_visits (day date NOT NULL, path text NOT NULL, n bigint NOT NULL, PRIMARY KEY (day, path))";
/** Visibility's own Neon database, over Neon's HTTP query endpoint (no driver needed). Parameterised queries only. */
export function neonSiteStore(connectionString, { fetchImpl = fetch } = {}) {
  const host = new URL(connectionString).hostname;
  const q = async (query, params = []) => {
    const r = await fetchImpl(`https://${host}/sql`, { method: "POST", headers: { "Neon-Connection-String": connectionString, "Content-Type": "application/json" }, body: JSON.stringify({ query, params }) });
    if (!r.ok) throw new Error(`the site database answered HTTP ${r.status}`);
    return (await r.json()).rows ?? [];
  };
  let ready = null;
  const init = () => (ready ??= (async () => {
    await q("CREATE TABLE IF NOT EXISTS visibility_leads (email text NOT NULL, marketing boolean NOT NULL, consent_text text NOT NULL, tested_url text, score integer, at timestamptz NOT NULL, PRIMARY KEY (email, tested_url))");
    await q("CREATE TABLE IF NOT EXISTS visibility_free_tests (id bigserial PRIMARY KEY, site text NOT NULL, score integer, pages integer NOT NULL, at timestamptz NOT NULL)");
    /* RR-303: the unsubscribe token and the report-sent flag; the licences; the checkout sessions */
    await q("ALTER TABLE visibility_leads ADD COLUMN IF NOT EXISTS unsub_token text, ADD COLUMN IF NOT EXISTS unsubscribed boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS report_emailed boolean");
    await q("CREATE TABLE IF NOT EXISTS visibility_licences (account text PRIMARY KEY, plan text NOT NULL, status text NOT NULL, period_end timestamptz NOT NULL, subscription text)");
    await q("CREATE TABLE IF NOT EXISTS visibility_checkouts (session_id text PRIMARY KEY, licence_key text NOT NULL, plan text NOT NULL, at timestamptz NOT NULL)");
    /* RR-304: the owner licence — its kind and licensee; it has no expiry */
    await q("ALTER TABLE visibility_licences ADD COLUMN IF NOT EXISTS kind text, ADD COLUMN IF NOT EXISTS licensee text, ALTER COLUMN period_end DROP NOT NULL");
    /* RR-305 B3: the admin sessions (by token hash), the counted hits (failed logins, free tests) and each day's salt */
    await q("CREATE TABLE IF NOT EXISTS visibility_admin_sessions (token_hash text PRIMARY KEY, email text NOT NULL, until_ms bigint NOT NULL)");
    await q("CREATE TABLE IF NOT EXISTS visibility_hits (key text NOT NULL, at_ms bigint NOT NULL)");
    await q("CREATE INDEX IF NOT EXISTS visibility_hits_key ON visibility_hits (key)");
    await q("CREATE TABLE IF NOT EXISTS visibility_day_salts (day text PRIMARY KEY, salt text NOT NULL)");
    /* RR-414: the admin panel's fields (keepPanelFields) — added once, empty for every licence that exists */
    await q("ALTER TABLE visibility_licences ADD COLUMN IF NOT EXISTS email text, ADD COLUMN IF NOT EXISTS granted_by text, ADD COLUMN IF NOT EXISTS granted_at timestamptz, ADD COLUMN IF NOT EXISTS reason text, ADD COLUMN IF NOT EXISTS started_at timestamptz, ADD COLUMN IF NOT EXISTS last_seen timestamptz, ADD COLUMN IF NOT EXISTS log text");
  })());
  const ts = (v) => (v === null || v === undefined ? undefined : new Date(v).toISOString());
  const panelOf = (r) => Object.fromEntries(Object.entries({ email: r.email ?? undefined, grantedBy: r.granted_by ?? undefined, grantedAt: ts(r.granted_at), reason: r.reason ?? undefined, startedAt: ts(r.started_at), lastSeen: ts(r.last_seen), log: r.log ? (() => { try { return JSON.parse(r.log); } catch { return undefined; } })() : undefined }).filter(([, v]) => v !== undefined));
  return Object.freeze({
    kind: "NEON",
    async sessionSet(hash, rec) { await init(); await q("DELETE FROM visibility_admin_sessions WHERE until_ms < $1", [Date.now()]); await q("INSERT INTO visibility_admin_sessions (token_hash, email, until_ms) VALUES ($1, $2, $3) ON CONFLICT (token_hash) DO UPDATE SET email = $2, until_ms = $3", [hash, rec.email, rec.until]); },
    async sessionGet(hash) { await init(); const r = await q("SELECT email, until_ms AS until FROM visibility_admin_sessions WHERE token_hash = $1", [hash]); return r[0] ? { email: r[0].email, until: Number(r[0].until) } : null; },
    async sessionDelete(hash) { await init(); await q("DELETE FROM visibility_admin_sessions WHERE token_hash = $1", [hash]); },
    async hitsSince(key, since) { await init(); return Number((await q("SELECT count(*)::int AS n FROM visibility_hits WHERE key = $1 AND at_ms >= $2", [key, since]))[0]?.n ?? 0); },
    async hitAdd(key, at) { await init(); await q("DELETE FROM visibility_hits WHERE at_ms < $1", [at - 2 * DAY_MS]); await q("INSERT INTO visibility_hits (key, at_ms) VALUES ($1, $2)", [key, at]); },
    /* one statement: counted and taken together, so two instances cannot both take the last test */
    async limitTake(key, limit, at) { await init(); await q("DELETE FROM visibility_hits WHERE at_ms < $1", [at - 2 * DAY_MS]); const r = await q("WITH c AS (SELECT count(*)::int AS n FROM visibility_hits WHERE key = $1) INSERT INTO visibility_hits (key, at_ms) SELECT $1, $2 FROM c WHERE c.n < $3 RETURNING (SELECT n FROM c) AS n", [key, at, limit]); return r.length ? { ok: true, used: Number(r[0].n) + 1 } : { ok: false, used: limit }; },
    async daySalt(day) { await init(); await q("DELETE FROM visibility_day_salts WHERE day < $1", [day]); await q("INSERT INTO visibility_day_salts (day, salt) VALUES ($1, $2) ON CONFLICT (day) DO NOTHING", [day, randomBytes(16).toString("hex")]); return (await q("SELECT salt FROM visibility_day_salts WHERE day = $1", [day]))[0].salt; },
    async addLead(l) { await init(); await q("INSERT INTO visibility_leads (email, marketing, consent_text, tested_url, score, at, unsub_token) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (email, tested_url) DO NOTHING", [l.email, l.marketing, l.consentText, l.testedUrl, l.score, l.at, l.unsubToken]); return true; },
    async listLeads() { await init(); return q("SELECT email, marketing, tested_url AS \"testedUrl\", score, at FROM visibility_leads ORDER BY at DESC"); },
    /* its own small table, made at the first visit: a page view never waits for the whole start-up above */
    async addVisit({ day, path }) { const put = () => q("INSERT INTO visibility_visits (day, path, n) VALUES ($1, $2, 1) ON CONFLICT (day, path) DO UPDATE SET n = visibility_visits.n + 1", [day, path]); try { await put(); } catch { await q(VISITS_TABLE); await put(); } return true; },
    async listVisits({ since = "2000-01-01" } = {}) { await q(VISITS_TABLE); return (await q("SELECT day::text AS day, path, n FROM visibility_visits WHERE day >= $1 ORDER BY day DESC, n DESC", [since])).map((r) => ({ day: String(r.day).slice(0, 10), path: r.path, n: Number(r.n) })); },
    async addTest(t) { await init(); await q("INSERT INTO visibility_free_tests (site, score, pages, at) VALUES ($1, $2, $3, $4)", [t.site, t.score, t.pages, t.at]); return true; },
    async listTests() { await init(); return q("SELECT site, score, pages, at FROM visibility_free_tests ORDER BY at DESC LIMIT 5000"); },
    async unsubscribe(token) { await init(); if (!token) return false; return (await q("UPDATE visibility_leads SET marketing = false, unsubscribed = true WHERE unsub_token = $1 RETURNING email", [token])).length > 0; },
    async markEmailed(email, testedUrl, sent) { await init(); await q("UPDATE visibility_leads SET report_emailed = $3 WHERE email = $1 AND tested_url = $2", [email, testedUrl, sent]); },
    async accounts() { await init(); return Object.fromEntries((await q("SELECT account, plan, status, period_end AS \"periodEnd\", subscription, kind, licensee, email, granted_by, granted_at, reason, started_at, last_seen, log FROM visibility_licences")).map((r) => [r.account, { plan: r.plan, status: r.status, periodEnd: r.periodEnd === null ? null : new Date(r.periodEnd).toISOString(), subscription: r.subscription, ...(r.kind ? { kind: r.kind, licensee: r.licensee } : {}), ...panelOf(r) }])); },
    /* RR-414: the panel's fields are written when given and KEPT when not (COALESCE) — a Stripe event never wipes them; last_seen only by touchLicence */
    async saveAccounts(acc) { await init(); for (const [k, v] of Object.entries(acc)) await q("INSERT INTO visibility_licences (account, plan, status, period_end, subscription, kind, licensee, email, granted_by, granted_at, reason, started_at, log) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) ON CONFLICT (account) DO UPDATE SET plan = $2, status = $3, period_end = $4, subscription = $5, kind = $6, licensee = $7, email = COALESCE($8, visibility_licences.email), granted_by = COALESCE($9, visibility_licences.granted_by), granted_at = COALESCE($10, visibility_licences.granted_at), reason = COALESCE($11, visibility_licences.reason), started_at = COALESCE($12, visibility_licences.started_at), log = COALESCE($13, visibility_licences.log)", [k, v.plan, v.status, v.periodEnd, v.subscription, v.kind ?? null, v.licensee ?? null, v.email ?? null, v.grantedBy ?? null, v.grantedAt ?? null, v.reason ?? null, v.startedAt ?? null, v.log ? JSON.stringify(v.log) : null]); },
    /* RR-414: the app's last licence check (the panel's "last activation") */
    async touchLicence(account, at) { await init(); await q("UPDATE visibility_licences SET last_seen = $2 WHERE account = $1", [account, at]); },
    async addCheckout(c) { await init(); await q("INSERT INTO visibility_checkouts (session_id, licence_key, plan, at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING", [c.sessionId, c.licenceKey, c.plan, c.at]); },
    async checkout(sessionId) { await init(); const r = await q("SELECT session_id AS \"sessionId\", licence_key AS \"licenceKey\", plan, at FROM visibility_checkouts WHERE session_id = $1", [sessionId]); return r[0] ?? null; },
  });
}

/** The store for this run: Neon when its variable is set, else the local file store — named either way. */
/** RR-303 F: on Vercel there is no lasting disk — without the database nothing is stored (named), never a file that vanishes */
export const disabledStore = () => Object.freeze({ kind: "NOT CONNECTED (no database: VISIBILITY_SITE_DATABASE_URL)", ...memoryCounters(), async addLead() { return false; }, async listLeads() { return []; }, async addTest() { return false; }, async listTests() { return []; }, async addVisit() { return false; }, async listVisits() { return []; }, async unsubscribe() { return false; }, async markEmailed() {}, async accounts() { return {}; }, async saveAccounts() { throw new Error("no database"); }, async touchLicence() {}, async addCheckout() { throw new Error("no database"); }, async checkout() { return null; } });
export const siteStore = ({ env = process.env, localDir }) => (env[KEY_NAMES.database] ? neonSiteStore(env[KEY_NAMES.database]) : env.VERCEL ? disabledStore() : fileSiteStore(localDir));

/* 🔴 RR-474 item 16 (owner: "site tracking shows zero") · what was wrong: no table held a visit at all, the selling site's form asked for no email, and a test that
 * could not be stored was dropped without a word. Now a page view is ONE number per day and page (no address, no cookie, no browser name kept), and a
 * failure to store anything is said in the log by its step's name only. */
const BOT = /bot|crawl|spider|slurp|preview|monitor|headless|curl|wget|python|node-fetch|axios|lighthouse|uptime|scanner|facebookexternalhit|undici/i;
/** is this request a person's page view? (the browser's name is looked at here and kept nowhere) */
export const isVisit = (req) => req.method === "GET" && /text\/html/.test(String(req.headers.accept ?? "")) && Boolean(req.headers["user-agent"]) && !BOT.test(String(req.headers["user-agent"])) && !/prefetch|prerender/i.test(String(req.headers["sec-purpose"] ?? req.headers.purpose ?? ""));
/** store something without ever failing the page; a failure leaves one line in the log: the step's name, never what was to be stored */
export async function keep(step, fn, { log = console.error } = {}) { try { const r = await fn(); if (r === false) log(`NOT STORED · ${step} · no database is connected`); return r !== false; } catch (e) { log(`NOT STORED · ${step} · ${String(e?.message ?? "error").replace(/\s+/g, " ").slice(0, 80)}`); return false; } }
/** page views by day (newest first) and by page, from [{ day, path, n }] */
export function visitTotals(rows) {
  const by = (k) => { const m = new Map(); for (const r of rows) m.set(r[k], (m.get(r[k]) ?? 0) + Number(r.n)); return m; };
  return { total: rows.reduce((a, r) => a + Number(r.n), 0), days: [...by("day")].sort((a, b) => b[0].localeCompare(a[0])).map(([day, n]) => ({ day, n })), pages: [...by("path")].sort((a, b) => b[1] - a[1]).map(([path, n]) => ({ path, n })) };
}

/** Per day: the free tests, the leads, and how many leads said yes to marketing. Newest day first. */
export function dailyCounts(tests, leads) {
  const days = new Map();
  const day = (at) => String(at).slice(0, 10);
  const row = (d) => days.get(d) ?? days.set(d, { day: d, tests: 0, leads: 0, marketingYes: 0 }).get(d);
  for (const t of tests) row(day(t.at)).tests += 1;
  for (const l of leads) { const r = row(day(l.at)); r.leads += 1; if (l.marketing === true) r.marketingYes += 1; }
  return [...days.values()].sort((a, b) => b.day.localeCompare(a.day));
}

/** The leads as CSV (email, site, date, marketing yes/no). A cell that a spreadsheet would run as a formula is made plain text. */
export function leadsCsv(leads) {
  const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return ["email,site,date,marketing", ...leads.map((l) => [l.email, l.testedUrl ?? "", String(l.at).slice(0, 10), l.marketing === true ? "yes" : "no"].map(cell).join(","))].join("\r\n") + "\r\n";
}

/** almi-oet src/lib/founder.ts isAdmin: the founder always; others from the comma-separated list in ADMIN_EMAILS. */
export function isAdmin(email, env = process.env) {
  if (typeof email !== "string" || !email) return false;
  const e = email.trim().toLowerCase();
  if (e === FOUNDER_EMAIL) return true;
  return String(env[KEY_NAMES.adminEmails] ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean).includes(e);
}

/** The admin password's hash, in the form scrypt$<salt hex>$<hash hex> (made once by the owner; never the password itself). */
export const hashPassword = (password, salt = randomBytes(16)) => `scrypt$${salt.toString("hex")}$${scryptSync(password, salt, 32).toString("hex")}`;
export function passwordMatches(password, stored) {
  const m = /^scrypt\$([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(String(stored ?? ""));
  if (!m || typeof password !== "string") return false;
  const got = scryptSync(password, Buffer.from(m[1], "hex"), 32);
  return timingSafeEqual(got, Buffer.from(m[2], "hex"));
}

/** Admin sessions: an allowed email AND its password; random tokens, kept only as hashes, 8 hours; failed logins limited (5 per 15 min). */
/* RR-305 B3: kept in the store (shared by every instance), never in this process's memory; a failed login is counted by a hash of the address */
export function adminSessions({ now = () => Date.now(), env = process.env, store = memoryCounters() } = {}) {
  const h = (t) => createHash("sha256").update(t).digest("hex");
  return Object.freeze({
    async login(email, password, stored, who) {
      if (!stored) return { ok: false, why: "The admin page is off: no admin password is configured." };
      const failKey = `fail:${h(String(who))}`;
      if ((await store.hitsSince(failKey, now() - 15 * 60000)) >= 5) return { ok: false, why: "Too many tries — wait 15 minutes." };
      /* one answer for a wrong email and a wrong password: the page never says which emails are admins */
      if (!isAdmin(email, env) || !passwordMatches(password, stored)) { await store.hitAdd(failKey, now()); return { ok: false, why: "Wrong email or password." }; }
      const token = randomBytes(32).toString("hex");
      await store.sessionSet(h(token), { until: now() + 8 * 3600000, email: email.trim().toLowerCase() });
      return { ok: true, token };
    },
    async who(token) { if (typeof token !== "string" || !token) return null; const s = await store.sessionGet(h(token)); return s && s.until > now() ? s.email : null; },
    async valid(token) { return (await this.who(token)) !== null; },
    async logout(token) { if (typeof token === "string" && token) await store.sessionDelete(h(token)); },
  });
}
