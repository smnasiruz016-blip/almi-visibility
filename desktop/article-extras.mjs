/**
 * RR-493 · WHAT A FINISHED ARTICLE STILL NEEDED
 *   · CNT-05, links to the client's own pages: 3 to 5 in the article, each where its sentence already speaks about that page. Only pages the app
 *     has read on the site (or published there), each opened again now (a 200 answer, not marked noindex). An address is never made up.
 *   · CNT-04 and CNT-11, a cover picture: the article's headline on the site's own colours, drawn by the browser already on the computer
 *     (no AI picture, no stock photo), with its alt text.
 *   · CNT-04, the time of day an article goes out.
 */
import { labelImage } from "./image-label.mjs"; // RR-493
import { countriesIn } from "./world.mjs";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { browserPath } from "./render-page.mjs";

export const LINKS = Object.freeze({ min: 3, max: 5 });
const STOP = new Set("a an and are as at be by can do does for from get how i in into is it its my of on or our the their this to vs was we what when where which who why will with you your best free online page home guide".split(" "));
const NOT_A_PAGE = /\/(?:privacy|terms|cookie|login|log-in|sign-?in|sign-?up|register|account|dashboard|cart|checkout|contact|admin|legal|refund)[^/]*\/?$/i;
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = (s) => String(s ?? "").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const wordsOf = (t) => unesc(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const stem = (w) => w.replace(/(?:ies)$/, "y").replace(/(?<=\w{3})s$/, "");
const key = (u) => { try { const x = new URL(u); return `${x.host.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}`; } catch { return null; } };
/** the page's own name: its title without the site's name after a bar */
export const pageName = (p) => String(p.h1 || p.title || "").split(/\s[|·–—]\s/)[0].replace(/\s+/g, " ").trim();

/** the pages an article may link to: on the same site, with a real name, never itself, the home page, or an account or legal page */
export function linkable(pages, { self, origin }) {
  const seen = new Set([key(self)]), out = [];
  for (const p of pages ?? []) { const k = key(p.url); let x; try { x = new URL(p.url); } catch { continue; } if (!k || seen.has(k) || x.origin !== origin || x.pathname.replace(/\/+$/, "") === "" || NOT_A_PAGE.test(x.pathname) || p.noindex === true) continue; const name = pageName(p); if (wordsOf(name).filter((w) => !STOP.has(w)).length < 1) continue; seen.add(k); out.push({ url: p.url, name }); }
  return out;
}
/** the phrases a page is known by, longest first: runs of 2 to 5 words of its name holding two words that carry its subject */
function phrases(name, common) {
  const w = wordsOf(name), out = [];
  for (let n = Math.min(5, w.length); n >= 2; n--) for (let i = 0; i + n <= w.length; i++) { const g = w.slice(i, i + n); if (STOP.has(g[0]) || STOP.has(g.at(-1)) || g.filter((x) => !STOP.has(x)).length < 2 || g.every((x) => STOP.has(x) || common.has(stem(x)))) continue; out.push(g); }
  return out;
}
/**
 * The links placed in the article's own sentences. pages: linkable(...) already opened. → { html, links: [{ url, words }] }
 * A page whose name no sentence holds is offered at the end of the section nearest to it ("Read next: …"), so a reader still meets it in its place.
 */
export function placeLinks(html, pages, { min = LINKS.min, max = LINKS.max } = {}) {
  const m = /<article\b[\s\S]*<\/article>/.exec(html); if (!m || !pages.length) return { html, links: [] };
  let body = m[0]; const links = [], used = new Set(), n = new Map(); for (const p of pages) for (const w of new Set(wordsOf(p.name).map(stem))) n.set(w, (n.get(w) ?? 0) + 1);
  const common = new Set([...n].filter(([, c]) => c > Math.max(2, pages.length * 0.5)).map(([w]) => w)); // a word nearly every page has (the subject itself) tells no page apart
  const cut = body.indexOf('<section class="faq"'), zone = (b) => (cut < 0 ? b.length : b.indexOf('<section class="faq"'));
  const want = pages.flatMap((p) => phrases(p.name, common).map((g) => ({ p, g }))).sort((a, b) => b.g.length - a.g.length);
  for (const { p, g } of want) {
    if (links.length >= max) break; if (used.has(p.url)) continue;
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${g.map((x) => `${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?`).join("[\\s\\-’']+")})(?![\\p{L}\\p{N}])`, "iu");
    let done = false; body = body.slice(0, zone(body)).replace(/<(p|li)\b([^>]*)>([\s\S]*?)<\/\1>/g, (all, tag, attrs, inner) => {
      if (done || /data-cta|class="(?:byline|cta-row)/.test(attrs) || /data-own-link/.test(inner)) return all;
      const bits = inner.split(/(<a\b[\s\S]*?<\/a>|<[^>]+>)/g); for (let i = 0; i < bits.length; i += 2) { const hit = re.exec(bits[i]); if (!hit) continue; const at = hit.index + hit[1].length; bits[i] = `${bits[i].slice(0, at)}<a data-own-link href="${esc(p.url)}">${hit[2]}</a>${bits[i].slice(at + hit[2].length)}`; links.push({ url: p.url, words: hit[2] }); used.add(p.url); done = true; return `<${tag}${attrs}>${bits.join("")}</${tag}>`; }
      return all; }) + body.slice(zone(body));
  }
  if (links.length < min) {
    const secs = [...body.slice(0, zone(body)).matchAll(/<section(?: class="answer")?>[\s\S]*?<\/section>/g)].map((s) => ({ text: s[0], words: new Set(wordsOf(s[0].replace(/<[^>]+>/g, " ")).map(stem)) })), all = new Set(secs.flatMap((s) => [...s.words]));
    const rest = pages.filter((p) => !used.has(p.url)).map((p) => { const w = [...new Set(wordsOf(p.name).filter((x) => !STOP.has(x)).map(stem))]; return { p, w, score: w.filter((x) => all.has(x)).length / Math.max(1, w.length) }; }).filter((x) => x.score >= 0.5).sort((a, b) => b.score - a.score), busy = new Set();
    for (const { p, w } of rest) { if (links.length >= min || !secs.length) break; const s = secs.filter((x) => !busy.has(x)).sort((a, b) => w.filter((x) => b.words.has(x)).length - w.filter((x) => a.words.has(x)).length)[0]; if (!s) break; busy.add(s); const line = `<p>Read next: <a data-own-link href="${esc(p.url)}">${esc(p.name)}</a></p></section>`; body = body.replace(s.text, () => s.text.replace(/<\/section>$/, () => line)); links.push({ url: p.url, words: p.name }); used.add(p.url); }
  }
  return { html: html.replace(m[0], () => body), links };
}
/** which of these pages really open now (200, a page, not noindex). fetchImpl injected */
export async function openNow(pages, { fetchImpl = fetch, most = 40, userAgent = "AlmiVisibility" } = {}) {
  const list = pages.slice(0, most), ok = []; let next = 0;
  const one = async () => { while (next < list.length) { const i = next++; try { const r = await fetchImpl(list[i].url, { redirect: "manual", headers: { "user-agent": userAgent }, signal: AbortSignal.timeout(15000) }); const t = r.status === 200 && /html/i.test(r.headers.get("content-type") ?? "") ? await r.text() : null; if (t && !/noindex/i.test(r.headers.get("x-robots-tag") ?? "") && !/<meta\b[^>]*name=["']robots["'][^>]*noindex/i.test(t)) ok.push(i); } catch { /* it does not open: it is not linked */ } } };
  await Promise.all(Array.from({ length: 6 }, one)); return ok.sort((a, b) => a - b).map((i) => list[i]);
}
/** the pages nearest to the article first (by shared words), so the ones opened are the ones that can be used */
export const nearest = (pages, text) => { const have = new Set(wordsOf(text).map(stem)), places = new Set(countriesIn(text)); /* RR-493 (live: "OET for Doctors from Iran" under an article on letter writing): a page about a country the article does not name is no reading for its reader */ return pages.filter((p) => countriesIn(p.name).every((c) => places.has(c))).map((p) => { const w = wordsOf(p.name).filter((x) => !STOP.has(x)).map(stem); return { p, s: w.filter((x) => have.has(x)).length / Math.max(1, w.length) }; }).sort((a, b) => b.s - a.s).map((x) => x.p); };

/* ── pictures: an HTML card drawn to a PNG by the computer's own browser ── */
export async function drawPng(html, { width, height, exe = browserPath(), timeoutMs = 40000 }) {
  if (!exe) return null; const dir = mkdtempSync(join(tmpdir(), "almivis-picture-"));
  try { const page = join(dir, "p.html"), out = join(dir, "p.png"); writeFileSync(page, html);
    await new Promise((done) => execFile(exe, ["--headless=new", "--disable-gpu", "--disable-extensions", "--no-first-run", "--disable-sync", "--hide-scrollbars", "--force-device-scale-factor=1", `--user-data-dir=${join(dir, "profile")}`, `--window-size=${width},${height}`, `--screenshot=${out}`, pathToFileURL(page).href], { timeout: timeoutMs, windowsHide: true }, () => done()));
    const png = readFileSync(out); return png.subarray(1, 4).toString("latin1") === "PNG" ? labelImage(png) ?? png : null; /* RR-493 CNT-11: drawn by a program, and the file says so */
  } catch { return null; } finally { try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* a left-over temp folder harms nothing */ } }
}
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export function coverHtml({ title, brand, color = null }) {
  const c = HEX.test(color ?? "") ? color : "#1d4ed8", size = title.length > 80 ? 54 : title.length > 50 ? 64 : 76;
  return `<!doctype html><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;display:flex;flex-direction:column;justify-content:space-between;padding:72px;background:#fff;color:#111827;font-family:"Segoe UI",system-ui,sans-serif;border-left:28px solid ${c}}h1{font-size:${size}px;line-height:1.15;font-weight:700;overflow-wrap:anywhere}p{font-size:34px;font-weight:600;color:#374151}</style><h1>${esc(title)}</h1><p>${esc(brand)}</p>`;
}
/** → { png, alt, name } or null when no browser is on the computer */
export async function coverPicture({ title, brand, color = null, draw = drawPng }) { const png = await draw(coverHtml({ title, brand, color }), { width: 1200, height: 630 }), alt = `Cover: ${title}`.slice(0, 125); return png ? { png: labelImage(png, { alt }) ?? png, alt, name: `${String(title).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "cover"}.png` } : null; }

/* ── the time of day ── */
export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** has today's hour come (this computer's clock)? no hour chosen = any time */
export const timeHasCome = (at, now = new Date()) => !TIME.test(at ?? "") || `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` >= at;
