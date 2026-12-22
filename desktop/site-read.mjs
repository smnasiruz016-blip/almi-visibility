/**
 * 🔴 RR-307 B1 · VISIBILITY READS THE CLIENT'S OWN SITE (owner: "it didn't get any info other than the description"). The full version of
 * the public free test's reader (site/free-test.mjs): the same safety — only http(s) on a PUBLIC address (never a private or local one),
 * ROBOTS OBEYED (an unreadable robots.txt fails closed), GET only, no cookies, no form, no login, ONE request at a time, PACED — but more:
 *   · the pages: from the sitemap (robots.txt "Sitemap:" lines and /sitemap.xml) and from the links on EVERY page read, up to 250 pages (RR-492: it was 50, and faults on later pages were missed);
 *   · per page: its title, description, headings, prices, facts (sentences with numbers), questions and answers (FAQ markup, <details>,
 *     headings that ask), structured data types, images without a text, links;
 *   · the design: the logo, the menu and the footer — for drafts that look like the client's own pages;
 *   · security: does http:// lead to https://?  links: does each internal link open? — so Security and Links are measured, not left out.
 * Fetches through the injected fetchImpl; writes nothing (the caller keeps the result in the product's own folder, never the pages' HTML).
 */
import { testableUrl, privateAddress } from "../site/free-test.mjs";
import { createRobotsCache, parseRobots, isAllowedByRules } from "../src/crawl/robots.mjs";
import { parseSitemap, extractLinkDetails } from "../src/crawl/seeds.mjs";
import { discoverBlocks } from "../src/page/structured-data.mjs";
import { visibleText } from "../src/audit/shell.mjs";
import { AI_SEARCH_BOTS } from "../src/page/page-gates.mjs";
import { cleanAnswer, wholeSentences } from "./web-text.mjs";
const ANSWER_MAX = 1500;

export const FULL = Object.freeze({ pages: 250, linkChecks: 200, renders: 10, paceMs: 1000, timeoutMs: 15000, silent: 6, maxBytes: 2_000_000, sitemaps: 3 });
import { USER_AGENT } from "./user-agent.mjs"; // RR-328: one module of its own
export { USER_AGENT };
import { siteHealth, pageFacts, aiBotAccess, robotsLine, keyOf } from "./site-health.mjs"; // RR-492
const readsEmpty = (html, url) => pageFacts({ url, html }).needsScript;
const htmlish = (u) => !/\.(pdf|jpe?g|png|gif|webp|svg|zip|mp4|mp3|css|js|xml|json|ico|txt|woff2?)(\?|$)/i.test(u);
const decode = (s) => String(s ?? "").replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d{1,7});/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, " ");
const strip = (s) => decode(String(s ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const one = (re, html) => { const m = re.exec(html); return m ? strip(m[1]) : null; };
const all = (re, html) => [...String(html).matchAll(re)].map((m) => strip(m[1])).filter(Boolean);
const attr = (tag, name) => { const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i").exec(tag); return m ? decode(m[1]) : null; };
const PRICE = /(?:[$£€₹]|\b(?:USD|GBP|EUR|PKR|INR|AUD|CAD|Rs\.?)\s?)\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?(?:\/|per)\s?(?:month|mo|year|yr|week|day))?/gi;

/* RR-308 C2 (owner: "the /signup?next=… page was checked"): an address that should not be in search — and so is not checked */
const NOT_FOR_SEARCH = /\/(sign-?up|sign-?in|log-?in|log-?out|register|account|my-account|profile|cart|basket|checkout|admin|wp-admin|wp-login\.php|dashboard|password|reset-password|forgot-password|auth|oauth|callback|unsubscribe)(\/|$|\.)/i;
export function notForSearch(u) { let x; try { x = new URL(u); } catch { return null; } if (NOT_FOR_SEARCH.test(x.pathname)) return "signup"; if (x.search) return "parameters"; return null; }
export function notCheckedLine(n) {
  const parts = [n.signup.length ? `${n.signup.length} sign-up, log-in or account page${n.signup.length === 1 ? "" : "s"}` : null, n.parameters.length ? `${n.parameters.length} address${n.parameters.length === 1 ? "" : "es"} with ?parameters` : null, n.noindex.length ? `${n.noindex.length} page${n.noindex.length === 1 ? "" : "s"} marked "do not list in search" (noindex)` : null].filter(Boolean);
  return { signup: n.signup.slice(0, 20), parameters: n.parameters.slice(0, 20), noindex: n.noindex.slice(0, 20), total: n.signup.length + n.parameters.length + n.noindex.length, line: parts.length ? `Not checked: ${parts.join(", ")} — pages that should not be in search.` : null };
}

/** What one page says — pure: html in, facts out (the HTML itself is not kept). */
export function readPage(html, url) {
  const raw = String(html ?? "");
  /* RR-318 B (owner: FAQ answers "cut mid-word" and carrying "Source … checked …"): what a reader reads as the ANSWER leaves out the page's
   * source links, "· checked …" stamps, "Also asked: …" lines and the comparison tables — the sources stay on the visible page */
  const h = raw.replace(/<(a|span|p|div|small|cite|aside)\b[^>]*\bclass\s*=\s*["'][^"']*\b(src|source|sources|citation|cite|also|also-asked)\b[^"']*["'][^>]*>[\s\S]*?<\/\1>/gi, " ");
  const answer = (s) => { const t = cleanAnswer(strip(String(s ?? "").replace(/<table\b[\s\S]*?<\/table>/gi, " "))); return wholeSentences(t, ANSWER_MAX) ?? t; }; // never cut mid-word
  const body = visibleText(h.replace(/<(nav|header|footer)\b[\s\S]*?<\/\1>/gi, " "));
  const blocks = discoverBlocks(raw);
  const ldQA = [];
  for (const b of blocks) { const t = b.texts ?? []; for (let i = 0; i < t.length; i++) if (t[i].kind === "question" && t[i + 1]?.kind === "answer") ldQA.push({ q: strip(t[i].text), a: answer(t[i + 1].text), from: "structured data" }); }
  const details = [...h.matchAll(/<details\b[^>]*>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi)].map((m) => ({ q: strip(m[1]), a: answer(m[2]), from: "an open/close answer on the page" }));
  /* a heading that asks, and the paragraph that follows it (its direct answer, when there is one) */
  const asked = [...h.matchAll(/<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]>\s*(?:<[^p][^>]*>\s*)*(?:<p\b[^>]*>([\s\S]*?)<\/p>)?/gi)].map((m) => ({ q: strip(m[1]), a: m[2] ? answer(m[2]) : null })).filter((x) => /\?\s*$/.test(x.q)).map((x) => ({ ...x, from: "a heading on the page" }));
  /* the FIRST reading of a question wins: the page's own structured data (its clean answer) before the open/close text */
  const qa = [...[...ldQA, ...details, ...asked].filter((x) => x.q && x.q.length <= 200).reduce((m, x) => (m.has(x.q.toLowerCase()) ? m : m.set(x.q.toLowerCase(), x)), new Map()).values()];
  /* RR-333 (buyer walk: "Dental implants A dental implant at …"): a heading, a list item or a paragraph ends a sentence — a fact never starts
   * with the heading above it */
  const blocksText = h.replace(/<(nav|header|footer)\b[\s\S]*?<\/\1>/gi, " ").split(/<\/(?:h[1-6]|p|li|dt|dd|td|th|div|section|article|blockquote)>/i).map((x) => visibleText(x)).filter(Boolean);
  const facts = [...new Set(blocksText.flatMap((b) => b.split(/(?<=[.!?])\s+/)).map((x) => cleanAnswer(x)).filter((x) => /\d/.test(x) && x.length >= 25 && x.length <= 220))].slice(0, 8);
  const imgs = [...h.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  /* RR-308 C1: the page's own sentences, paragraph by paragraph (never the run-together text of cards and buttons) — what a description is
   * written from; C4: each price with the sentence it stands in (what it is for) */
  const main = h.replace(/<(nav|header|footer|script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ");
  const lead = [...new Set([...main.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => strip(m[1])).filter((t) => t.length >= 25).flatMap((t) => t.split(/(?<=[.!?])\s+(?=[\p{Lu}\d])/u)).map((s) => s.trim()).filter((s) => s.length >= 25 && s.length <= 300))].slice(0, 12);
  const priceContext = [];
  for (const s of [...lead, ...body.split(/(?<=[.!?])\s+/)]) for (const p of String(s).match(PRICE) ?? []) { const price = p.trim().replace(/[,.;:]+$/, ""); if (!priceContext.some((x) => x.price === price)) priceContext.push({ price, sentence: s.trim().slice(0, 240) }); }
  return Object.freeze({
    url,
    title: one(/<title\b[^>]*>([\s\S]*?)<\/title>/i, h),
    description: (() => { const m = /<meta\b[^>]*name\s*=\s*["']description["'][^>]*>/i.exec(h); return m ? attr(m[0], "content") : null; })(),
    h1: one(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i, h),
    h2: all(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, h).slice(0, 12),
    lang: attr(/<html\b[^>]*>/i.exec(h)?.[0] ?? "", "lang"),
    canonical: (() => { const m = /<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*>/i.exec(h); return m ? attr(m[0], "href") : null; })(),
    noindex: [...h.matchAll(/<meta\b[^>]*name\s*=\s*["']robots["'][^>]*>/gi)].some((m) => /noindex/i.test(attr(m[0], "content") ?? "")),
    hreflang: [...h.matchAll(/<link\b[^>]*rel\s*=\s*["']alternate["'][^>]*>/gi)].map((m) => attr(m[0], "hreflang")).filter(Boolean),
    prices: [...new Set((body.match(PRICE) ?? []).map((p) => p.trim().replace(/[,.;:]+$/, "")))].slice(0, 10),
    facts, qa, lead, priceContext: priceContext.slice(0, 10),
    structuredTypes: [...new Set(blocks.flatMap((b) => b.types))],
    imagesWithoutText: imgs.filter((t) => attr(t, "alt") === null).length, images: imgs.length,
    words: body ? body.split(/\s+/).length : 0,
  });
}

/** The client's design from its home page: logo, menu, footer, colours named in the page — for drafts that look like its own pages. */
export function readDesign(html, url) {
  const h = String(html ?? "");
  const abs = (s) => { try { return s ? new URL(s, url).href : null; } catch { return null; } };
  const logoTag = [...h.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]).find((t) => /logo/i.test(`${attr(t, "src")} ${attr(t, "alt")} ${attr(t, "class")}`));
  const og = /<meta\b[^>]*property\s*=\s*["']og:image["'][^>]*>/i.exec(h)?.[0];
  const icon = /<link\b[^>]*rel\s*=\s*["'][^"']*icon[^"']*["'][^>]*>/i.exec(h)?.[0];
  const nav = /<nav\b[^>]*>([\s\S]*?)<\/nav>/i.exec(h)?.[1] ?? /<header\b[^>]*>([\s\S]*?)<\/header>/i.exec(h)?.[1] ?? "";
  const footer = /<footer\b[^>]*>([\s\S]*?)<\/footer>/i.exec(h)?.[1] ?? "";
  const colours = [...new Set((h.match(/#[0-9a-f]{6}\b/gi) ?? []).map((c) => c.toLowerCase()))].slice(0, 6);
  return Object.freeze({
    siteName: (() => { const m = /<meta\b[^>]*property\s*=\s*["']og:site_name["'][^>]*>/i.exec(h); return m ? attr(m[0], "content") : one(/<title\b[^>]*>([\s\S]*?)<\/title>/i, h); })(),
    logo: abs(logoTag ? attr(logoTag, "src") : og ? attr(og, "content") : icon ? attr(icon, "href") : null),
    menu: [...nav.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => strip(m[1])).filter((x) => x && x.length <= 40).slice(0, 12),
    /* RR-314 B7: where each menu entry leads (its own page — on this site or another address of the same owner), so a video about a product
     * can link to THAT product's page; kept as the site has it, never made up */
    menuLinks: [...nav.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map((m) => ({ text: strip(m[2]), href: abs(attr(`<a${m[1]}>`, "href")) })).filter((x) => x.text && x.text.length <= 40 && /^https:\/\//.test(x.href ?? "")).slice(0, 20),
    footer: strip(footer).slice(0, 300) || null,
    colours,
  });
}

/**
 * 🔴 RR-355 Rule 1 (owner: "pages look EXACTLY like the client's site — the same header/menu, colours, fonts, footer") · THE SITE'S OWN
 * SHELL, read from its start page: its stylesheets and style blocks, its <header> (or first <nav>) and its <footer>, every address made
 * absolute, scripts, forms and event handlers taken out (a page only SHOWS the site's look — it never runs the site's code). Null when the
 * page has no header or no footer or no style: the app then says the page does not look like the site yet.
 */
export function shellOf(html, url) {
  const h = String(html ?? "");
  const abs = (s) => { try { return new URL(s, url).href; } catch { return null; } };
  const clean = (part) => String(part ?? "").replace(/<script\b[\s\S]*?<\/script>|<noscript\b[\s\S]*?<\/noscript>|<form\b[\s\S]*?<\/form>|<iframe\b[\s\S]*?<\/iframe>/gi, "")
    .replace(/\s(on[a-z]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(href|src|srcset|poster)\s*=\s*"([^"]*)"/gi, (m, a, v) => (a.toLowerCase() === "srcset" ? ` srcset="${v.split(",").map((x) => { const [u0, w] = x.trim().split(/\s+/); return [abs(u0), w].filter(Boolean).join(" "); }).join(", ")}"` : /^(javascript|data):/i.test(v.trim()) ? ` ${a}="#"` : ` ${a}="${abs(v) ?? "#"}"`))
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, v) => (/^data:/i.test(v) ? m : `url("${abs(v) ?? v}")`));
  const head = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(h)?.[1] ?? "";
  const links = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).filter((t) => /rel\s*=\s*["']?(?:stylesheet|preload)["']?/i.test(t) && (/rel\s*=\s*["']?stylesheet/i.test(t) || /as\s*=\s*["']?(?:style|font)/i.test(t)));
  const styles = [...h.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const header = /<header\b[\s\S]*?<\/header>/i.exec(h)?.[0] ?? /<nav\b[\s\S]*?<\/nav>/i.exec(h)?.[0] ?? null;
  const footer = [...h.matchAll(/<footer\b[\s\S]*?<\/footer>/gi)].at(-1)?.[0] ?? null;
  const bodyAttr = /<body\b([^>]*)>/i.exec(h)?.[1] ?? "", htmlAttr = /<html\b([^>]*)>/i.exec(h)?.[1] ?? "";
  const cls = (a) => /\bclass\s*=\s*"([^"]*)"/i.exec(a)?.[1] ?? "";
  if (!header || !footer || (!links.length && !styles.trim())) return null;
  return Object.freeze({ from: url, head: [...links.map((t) => clean(t)), styles.trim() ? `<style>${clean(styles)}</style>` : ""].join(""), header: clean(header), footer: clean(footer), htmlClass: cls(htmlAttr), bodyClass: cls(bodyAttr), lang: /\blang\s*=\s*"([^"]*)"/i.exec(htmlAttr)?.[1] ?? null });
}

/**
 * 🔴 RR-358 (owner's real run on 1.15.10: all 29 pages "This page does not look like your site yet." — his site-read.json was made on
 * 31 Oct by a version before RR-355, so it held no shell, and nothing read it again): the site's look, read again from its LIVE start
 * page — one page. → { ok: true, shell, from } or { ok: false, why } in plain words: what was opened, what it answered, how to fix it.
 */
export async function readShell({ url, fetchImpl = fetch, allowLocal = false, resolve }) {
  let start;
  if (allowLocal) { try { start = new URL(url).href; } catch { return { ok: false, why: `"${url}" is not a web address — fix it in Settings → Your product.` }; } }
  else { const t = await testableUrl(url, resolve ? { resolve } : {}); if (!t.ok) return { ok: false, why: `your home page ${url} could not be opened: ${t.why}` }; start = t.url; }
  let res; try { res = await fetchImpl(start, { method: "GET", redirect: "follow", headers: { "User-Agent": USER_AGENT, Accept: "text/html" }, signal: AbortSignal.timeout(FULL.timeoutMs) }); }
  catch (e) { return { ok: false, why: `your home page ${start} did not answer (${/timeout|abort/i.test(String(e?.name ?? e)) ? "no answer within 15 seconds" : "it could not be reached from this computer"}) — check that the site is up, then press Create SEO pages again.` }; }
  if (!res.ok) return { ok: false, why: `your home page ${start} answered ${res.status} instead of the page — check that it opens in a browser, then press Create SEO pages again.` };
  const html = Buffer.from(await res.arrayBuffer()).subarray(0, FULL.maxBytes).toString("utf8"), from = res.url || start;
  const shell = shellOf(html, from);
  if (shell) return { ok: true, shell, from };
  const lack = [!/<header\b|<nav\b/i.test(html) && "a header or menu", !/<footer\b/i.test(html) && "a footer", !/<link\b[^>]*stylesheet|<style\b/i.test(html) && "a stylesheet"].filter(Boolean);
  return { ok: false, why: `your home page ${from} was read, but it has no ${lack.join(", ") || "header, footer and styles"} in its HTML that Visibility can take (a site drawn only by JavaScript shows none) — connect WordPress or Shopify under Publish, and the pages are made inside your own theme.` };
}

/**
 * Read the site. Returns { ok, origin, readOn, pages:[readPage…], design, sitemap, robots, skipped, pageReads, securityReads, linkObs } —
 * pageReads/securityReads/linkObs are what the engine's own score (src/report/visibility-score.mjs) is made from; the caller does not keep
 * the HTML. `allowLocal` is for TESTS ONLY (a stand-in site on this computer).
 */
/* RR-499 (found on a real address, 22 Dec 2026): a domain seller's parking page was scored like a website (14/100, "write better titles"). The marks are the
 * parking services' own scripts, looked for in scripts, links and frames only — a page that merely writes about one is not parked */
const PARKING = /parking-lander|LANDER_SYSTEM|\bap\s*:\s*["']parking["']|sedoparking\.com|parkingcrew\.net|\bbodis\.com/i;
export const isParked = (html) => PARKING.test((String(html ?? "").match(/<script\b[^>]*>[\s\S]*?<\/script>|<(?:link|iframe|frame)\b[^>]*>/gi) ?? []).join("\n"));
export async function readSite({ url, fetchImpl = fetch, maxPages = FULL.pages, paceMs = FULL.paceMs, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), on = new Date().toISOString(), allowLocal = false, resolve, render = null, onProgress = () => {} }) {
  /* RR-307 (owner, 22 Oct): a long check shows how far it is — what it reads now, how many of how many, and about how long is left */
  const tell = (stage, done, of) => { try { onProgress({ stage, done, of, secondsLeft: Math.max(0, Math.round(((of - done) * Math.max(paceMs, 300)) / 1000)) }); } catch {} };
  tell("Opening your site", 0, 1);
  let start;
  if (allowLocal) { try { start = new URL(url).href; } catch { return { ok: false, why: "That is not a web address." }; } }
  else { const t = await testableUrl(url, resolve ? { resolve } : {}); if (!t.ok) return { ok: false, why: t.why }; start = t.url; }
  let origin = new URL(start).origin, last = 0;
  const pace = async () => { const wait = last + paceMs - Date.now(); if (wait > 0) await sleep(wait); last = Date.now(); };
  const getOnce = async (u, accept) => { await pace(); try { return await fetchImpl(u, { method: "GET", redirect: "manual", headers: { "User-Agent": USER_AGENT, Accept: accept }, signal: AbortSignal.timeout(FULL.timeoutMs) }); } catch (e) { return { failed: e.name === "TimeoutError" ? "timed out" : "no answer" }; } finally { last = Date.now(); } };
  /* RR-493 (live, 20 Dec): on a slow line one timeout is not a dead page: it is asked a second time before anything is said about it */
  const get = async (u, accept = "text/html") => { const r = await getOnce(u, accept); return r.failed ? getOnce(u, accept) : r; };
  /* RR-492: the address typed may only lead to the site's real address (example.com → www.example.com, http → https). That address is read;
   * a move to any OTHER site is not followed. Every hop passes the same safety test as the typed address. */
  for (let hop = 0, u = start; hop < 5; hop++) {
    const r = await get(u); if (r.failed || !(r.status >= 300 && r.status < 400) || !r.headers.get("location")) { if (hop && !r.failed) { start = u; origin = new URL(u).origin; } break; }
    const next = new URL(r.headers.get("location"), u), bare = (h) => h.replace(/^www\./, "");
    if (!/^https?:$/.test(next.protocol) || bare(next.hostname) !== bare(new URL(u).hostname) || (next.origin === new URL(u).origin && next.href === u)) break;
    if (!allowLocal && !(await testableUrl(next.href, resolve ? { resolve } : {})).ok) break;
    u = next.href;
  }
  const robots = createRobotsCache({ fetchImpl, userAgent: USER_AGENT, beforeRequest: pace });
  const skipped = [];
  /* robots.txt as text too: its Sitemap lines, and what it says to the AI search bots */
  const rt = await get(`${origin}/robots.txt`, "text/plain");
  const robotsTxt = rt.ok ? (await rt.text().catch(() => null))?.slice(0, 200000) ?? null : null;
  const sitemapUrls = new Set();
  const sitemaps = [...new Set([...(robotsTxt ? [...robotsTxt.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1]) : []), `${origin}/sitemap.xml`])].filter((s) => { try { return new URL(s).origin === origin; } catch { return false; } });
  let sitemapFound = false;
  for (let i = 0; i < sitemaps.length && i < FULL.sitemaps; i++) {
    tell("Reading your sitemap (the list of your pages)", 0, 1);
    const r = await get(sitemaps[i], "application/xml");
    if (!r.ok) continue;
    sitemapFound = true;
    const body = await r.text().catch(() => null); if (body === null) continue; /* RR-493: it stopped half-way */ const sm = parseSitemap(body.slice(0, 5_000_000));
    for (const u of sm.urls) if (u.startsWith(origin)) sitemapUrls.add(u);
    for (const s of sm.sitemaps) if (s.startsWith(origin) && sitemaps.length < 10) sitemaps.push(s);
  }
  const queue = [start, ...[...sitemapUrls].filter((u) => htmlish(u))], seen = new Set(), pages = [], pageReads = [], linkSets = new Map();
  let design = null, shell = null;
  const notChecked = { signup: [], parameters: [], noindex: [] };
  const raw = [], moves = new Map(), blocked = [], dead = new Map(), cut = new Set(); let rendered = 0, silent = [], stopped = false, parkedAt = null, robotsUnknown = null; // RR-492: what the whole-site checks read
  while (queue.length && pages.length < maxPages) {
    const aside = notChecked.noindex.length + skipped.length; tell("Reading your pages", pages.length + aside, Math.min(maxPages + aside, pages.length + aside + queue.length) + Math.min(FULL.linkChecks, 30)); /* RR-493: pages hidden from search are read too; without them the count looked stopped */
    const u = queue.shift();
    if (seen.has(u)) continue;
    seen.add(u);
    /* RR-308 C2: pages that should not be in search are not checked — sign-up, log-in and account pages, and addresses with ?parameters —
     * and are counted apart (never read, never scored) */
    const kind = u === start ? null : notForSearch(u);
    if (kind) { notChecked[kind].push(u); continue; }
    const allowed = await robots.check(u);
    if (!allowed.allowed) { if (allowed.state === "UNKNOWN" && u === start) robotsUnknown = allowed.reason ?? "no answer"; if (allowed.state !== "UNKNOWN") blocked.push({ url: u, rule: robotsLine(robotsTxt, "AlmiVisibility", new URL(u).pathname).line }); skipped.push({ url: u, why: allowed.state === "UNKNOWN" ? "robots.txt could not be read — not read" : "robots.txt asks us not to read it — not read" }); continue; }
    const res = await get(u);
    /* RR-493 (live, 20 Dec): the owner's line gave no answer for every page after the 49th; healthy pages were then called dead. Six in a row without an answer is the line or the whole site, never the pages */
    if (res.failed) { dead.set(keyOf(u), 0); skipped.push({ url: u, why: `could not be read (${res.failed})` }); silent.push(u); if (silent.length >= FULL.silent) { for (const s of silent) { dead.delete(keyOf(s)); cut.add(s); } stopped = true; break; } continue; } silent = [];
    if (res.status >= 300 && res.status < 400) { const to = res.headers.get("location"); if (to) { const next = new URL(to, u).href; moves.set(u, { status: res.status, to: next }); if (new URL(next).origin === origin && !seen.has(next)) queue.unshift(next); else skipped.push({ url: u, why: `moves to ${next}` }); } continue; }
    if (!res.ok || !/text\/html|application\/xhtml/i.test(res.headers.get("content-type") ?? "")) { if (!res.ok) dead.set(keyOf(u), res.status); skipped.push({ url: u, why: `not a web page (answer ${res.status})` }); continue; }
    /* RR-493 (live, 20 Dec): one page that stopped half-way lost the whole check; it is one page not read */
    const bytes = await res.arrayBuffer().catch(() => null); if (!bytes) { dead.delete(keyOf(u)); skipped.push({ url: u, why: "could not be read (it stopped half-way)" }); cut.add(u); continue; }
    let html = Buffer.from(bytes).subarray(0, FULL.maxBytes).toString("utf8"), ran = false; const xRobots = res.headers.get("x-robots-tag"); if (!parkedAt && isParked(html)) parkedAt = u;
    /* RR-492: a page that is empty until JavaScript runs is read again after it ran (when the app can), and said so */
    if (render && rendered < FULL.renders && readsEmpty(html, u)) { rendered++; tell("Opening a page that needs JavaScript", pages.length, pages.length + queue.length + 1); const after = await render(u).catch(() => null); if (after) { html = after.slice(0, FULL.maxBytes); ran = true; } }
    const seenPage = readPage(html, u), page = !seenPage.noindex && /\b(noindex|none)\b/i.test(xRobots ?? "") && pageFacts({ url: u, html, xRobots }).noindex ? Object.freeze({ ...seenPage, noindex: true }) : seenPage;
    const links = extractLinkDetails(html, u, { maxLinks: 300 }).links.map((l) => l.to.replace(/#.*$/, "")).filter((l) => { try { return new URL(l).origin === origin; } catch { return false; } });
    raw.push({ url: u, html, xRobots, links, rendered: ran });
    /* a page that asks search engines not to list it (noindex) is not scored — counted apart; its links are still followed */
    if (page.noindex && u !== start) { notChecked.noindex.push(u); for (const l of links) if (htmlish(l) && !seen.has(l) && !queue.includes(l)) queue.push(l); continue; }
    pageReads.push({ url: u, html, recorded_at: on, read_id: `site-read:${pages.length + 1}` });
    pages.push(page);
    if (!design) design = readDesign(html, u);
    if (!shell) shell = shellOf(html, u); // RR-355 Rule 1
    linkSets.set(u, [...new Set(links)]);
    for (const l of links) if (htmlish(l) && !seen.has(l) && !queue.includes(l)) queue.push(l);
  }
  /* RR-499: WHY nothing can be scored, so the screen names the true cause and its own fix (never "fix the address" for an address that opens) */
  if (parkedAt && (parkedAt === start || pages.find((p) => p.url === start)?.words === 0)) return { ok: false, why: `${start} shows a domain seller's parking page, not a website.`, cause: { kind: "parked", url: parkedAt }, skipped };
  const stop = blocked.find((b) => keyOf(b.url) === keyOf(start));
  if (!pages.length && stop) return { ok: false, why: `Your website opens, but its robots.txt tells readers to stay out: "${stop.rule}".`, cause: { kind: "robots", rule: stop.rule, origin, search: !isAllowedByRules(parseRobots(robotsTxt, "Googlebot"), start), sitemap: sitemapFound, pages: new Set(blocked.map((b) => keyOf(b.url))).size }, skipped };
  if (!pages.length && robotsUnknown) return { ok: false, why: `${origin}/robots.txt could not be read (${robotsUnknown}), so your pages were not read.`, cause: { kind: "robots-unknown", origin }, skipped };
  if (!pages.length) return { ok: false, why: skipped[0] ? `The site could not be read: ${skipped[0].why}.` : "The site could not be read.", skipped };
  /* security: does the http:// address lead to https://? (the start page) */
  const securityReads = [];
  if (start.startsWith("https://")) {
    const plain = await get(start.replace(/^https:/, "http:"));
    if (!plain.failed) securityReads.push({ url: start, kind: "PAGE", read: { status: 200 }, http: { redirectsToHttps: plain.status >= 300 && plain.status < 400 && /^https:\/\//i.test(plain.headers.get("location") ?? "") }, recorded_at: on, measurement_key: "site-read:https" });
  }
  /* links: each internal link target once — read pages are known to open; the rest are asked, robots obeyed, up to 60 */
  const status = new Map(pages.map((p) => [p.url, 200]));
  const targets = [...new Set([...linkSets.values()].flat())].filter((t) => !status.has(t));
  const toCheck = stopped ? [] : targets.slice(0, FULL.linkChecks), chains = new Map(); silent = [];
  const endOf = async (first) => {
    if (chains.has(first)) return chains.get(first);
    const hops = [], been = new Set(); let u = first, out = null;
    while (!out) {
      if (been.has(u)) { out = { hops, final: u, status: 0, loop: true }; break; } been.add(u);
      let m = moves.get(u), s = statusNow(u);
      if (!m && s === null) { if (new URL(u).origin !== origin || hops.length > 9 || !(await robots.check(u)).allowed) { out = { hops, final: u, status: null }; break; } const r = await get(u, "*/*"), loc = r.failed ? null : r.headers.get("location"); if (!r.failed && r.status >= 300 && r.status < 400 && loc) { m = { status: r.status, to: new URL(loc, u).href }; moves.set(u, m); } else { s = r.failed ? 0 : r.status; dead.set(keyOf(u), s); } }
      if (m) { hops.push({ url: u, ...m }); u = m.to; } else out = { hops, final: u, status: s };
    }
    chains.set(first, { start: first, loop: false, ...out, from: [...linkSets.entries()].filter(([, l]) => l.includes(first)).map(([f]) => f) }); return chains.get(first);
  };
  const openKeys = new Set(raw.map((p) => keyOf(p.url))), statusNow = (u) => (openKeys.has(keyOf(u)) ? 200 : dead.get(keyOf(u)) ?? null);
  for (const u of [...moves.keys()]) { const c = await endOf(u); status.set(u, c.loop ? 0 : c.status ?? 200); }
  for (const [i, t] of toCheck.entries()) {
    tell("Checking that your links open", i, toCheck.length);
    const allowed = await robots.check(t);
    if (!allowed.allowed) continue;
    const r = await get(t, "*/*");
    /* RR-492: a link that moves is followed to its end: a move to a dead page is a dead link, and a long chain is said */
    const to = !r.failed && r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    if (to) moves.set(t, { status: r.status, to: new URL(to, t).href });
    const end = to ? await endOf(t) : null;
    status.set(t, end ? (end.loop ? 0 : end.status ?? 200) : r.failed ? 0 : r.status);
    if (!r.failed) silent = []; else { silent.push(t); if (silent.length >= FULL.silent) { for (const s of silent) status.delete(s); stopped = true; break; } }
  }
  const linkObs = [...linkSets.entries()].flatMap(([from, tos]) => tos.filter((t) => status.has(t)).map((t) => ({ fromUrl: from, finalStatus: status.get(t), to: t })));
  /* what robots.txt tells the AI search bots about the start page */
  for (const [u, s] of status) if (!openKeys.has(keyOf(u)) && !moves.has(u)) dead.set(keyOf(u), s);
  /* canonical addresses that were not read: do they open? */
  for (const c of [...new Set(raw.flatMap((p) => pageFacts(p).canonicals.map((h) => { try { return new URL(h, p.url).href; } catch { return null; } })).filter(Boolean))].filter((c) => new URL(c).origin === origin && statusNow(c) === null && !moves.has(c)).slice(0, 20)) { if (!(await robots.check(c)).allowed) continue; const r = await get(c, "*/*"); dead.set(keyOf(c), r.failed ? 0 : r.status >= 300 && r.status < 400 ? 200 : r.status); }
  const health = siteHealth({ start: raw.find((p) => keyOf(p.url) === keyOf(start))?.url ?? raw[0].url, raw, sitemapUrls, statuses: dead, chains: [...chains.values()], blocked, complete: !stopped && !cut.size && !queue.some((u) => !seen.has(u)) });
  if (stopped) health.note = `The reading stopped after ${pages.length} pages: the site, or your internet connection, gave no answer ${FULL.silent} times in a row. No page is called broken for that. Check again later.`;
  const aiAccess = robotsTxt === null && rt.status !== 404 ? null : aiBotAccess(robotsTxt ?? "", new URL(start).pathname);
  const aiBots = Object.fromEntries(AI_SEARCH_BOTS.map((b) => [b, robotsTxt === null ? (rt.status === 404 ? true : null) : isAllowedByRules(parseRobots(robotsTxt, b), start)]));
  return Object.freeze({
    ok: true, origin, start, readOn: on, pages, design, shell, skipped, notChecked: notCheckedLine(notChecked),
    sitemap: { found: sitemapFound, urls: sitemapUrls.size },
    robots: { found: robotsTxt !== null, aiBots, aiAccess },
    health, stopped, // RR-492, RR-493
    /* for the five gates: the site's own robots.txt and its sitemap's addresses */
    robotsTxt, sitemapUrls: [...sitemapUrls].slice(0, 5000),
    brokenLinks: linkObs.filter((o) => o.finalStatus >= 400 || o.finalStatus === 0).map((o) => ({ from: o.fromUrl, to: o.to, status: o.finalStatus })),
    pageReads, securityReads, linkObs,
  });
}

/** E3 · does this address really open? (one GET, following moves). A "www." the client did not type is never added. */
export async function addressOpens(url, { fetchImpl = fetch, allowLocal = false } = {}) {
  let u; try { u = new URL(url); } catch { return { ok: false, why: "That is not a web address." }; }
  const noWww = u.hostname.startsWith("www.") ? u.href.replace("://www.", "://") : null;
  if (!allowLocal) { const t = await testableUrl(u.href); if (!t.ok) return { ok: false, why: t.why, suggestion: noWww }; }
  try {
    const r = await fetchImpl(u.href, { method: "GET", redirect: "follow", headers: { "User-Agent": USER_AGENT, Accept: "text/html" }, signal: AbortSignal.timeout(10000) });
    if (r.status < 400) return { ok: true, finalUrl: r.url || u.href };
    return { ok: false, why: `That address answers with an error (${r.status}).`, suggestion: u.hostname.startsWith("www.") ? u.href.replace("://www.", "://") : null };
  } catch { return { ok: false, why: "That address does not open — check it in your browser.", suggestion: u.hostname.startsWith("www.") ? u.href.replace("://www.", "://") : null }; }
}
export { privateAddress };
