/**
 * RR-492 · WHAT STANDS BEHIND A PAGE BEFORE IT GOES OUT. Pure: it reads the finished HTML.
 *   factReport(html)            → every sentence with a figure in it, and the source it stands next to (CNT-06)
 *   ownShare(pages)             → how much of each page's text stands on no other page of the set (PSEO-02, the doorway guard)
 */
import { likeness, NEAR_COPY, MIN_WORDS } from "./site-health.mjs";
const decode = (s) => String(s ?? "").replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => String.fromCodePoint(Math.min(parseInt(h, 16), 0x10ffff))).replace(/&#(\d{1,7});/g, (_, d) => String.fromCodePoint(Math.min(Number(d), 0x10ffff))).replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const strip = (h) => decode(String(h ?? "").replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
export const bodyOf = (html) => (/<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(html)?.[1] ?? /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ?? String(html ?? "")).replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " ");
const wordsOf = (s) => String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/* a figure a reader may check: a price, a percentage, a score, a count, a year of an event; not a list number or a "checked on" date */
const FIGURE = /(?:[$£€₹]\s?\d|\b\d+(?:[.,]\d+)*\s?(?:%|percent|per cent)|\b\d{1,3}(?:,\d{3})+\b|\b\d+(?:\.\d+)?\b)/;
const NOT_FACT = /\b(?:last checked|checked|updated|read on|source)\b[^.]{0,40}\d{4}-\d{2}-\d{2}/gi;
export function factReport(html, { site = null } = {}) {
  const host = (() => { try { return new URL(site).hostname.replace(/^www\./, ""); } catch { return null; } })(), main = bodyOf(String(html ?? "")).replace(/<!--[\s\S]*?-->/g, " ");
  const outside = (chunk) => [...chunk.matchAll(/<a\b[^>]*\bhref\s*=\s*["'](https?:\/\/[^"']+)["']/gi)].map((m) => decode(m[1])).filter((u) => { try { const h = new URL(u).hostname.replace(/^www\./, ""); return !host || h !== host; } catch { return false; } });
  /* a section runs from one heading to the next: a source given under a heading covers that section */
  const rows = [], parts = main.split(/(?=<h[1-6]\b)/i);
  for (const part of parts) {
    const inSection = outside(part), heading = strip(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(part)?.[1] ?? "");
    for (const block of part.replace(/<h[1-6]\b[\s\S]*?<\/h[1-6]>/gi, " ").split(/<\/(?:p|li|tr|dd|blockquote|div)>/i)) {
      const near = outside(block);
      for (const s of strip(block).split(/(?<=[.!?])\s+(?=[\p{Lu}\d"“])/u)) { const plain = s.replace(NOT_FACT, " ").replace(/\b\d{4}-\d{2}-\d{2}\b/g, " "); if (!FIGURE.test(plain) || wordsOf(plain).length < 4 || /^\d+ questions? answered below/i.test(plain)) continue; rows.push({ heading, sentence: s.slice(0, 400), source: near[0] ?? inSection[0] ?? null, where: near[0] ? "beside it" : inSection[0] ? "in its section" : null }); }
    }
  }
  const missing = rows.filter((r) => !r.source);
  return { facts: rows.length, sourced: rows.length - missing.length, missing: missing.length, rows, line: rows.length ? `${rows.length - missing.length} of ${rows.length} sentences with a figure have a source.` : "No sentence holds a figure that needs a source." };
}

/**
 * PSEO-02, the doorway guard. Each page is set against the one page of the set it is most like. Measured on 359 real drafts of AlmiOET: pages that
 * differ only by a profession's name share 96 to 97% with a sister; pages with their own facts share about 75%. Less than OWN_MIN of its own
 * text: a copy. Of a group of copies the first stays (a page already on the site always stays) and the others wait. Nothing is ever taken off a site here.
 */
export const OWN_MIN = 0.2, RUN = 5;
export function ownShare(pages, { onSite = () => false } = {}) {
  const runs = pages.map((p) => { const w = wordsOf(strip(bodyOf(p.html))), s = new Set(); for (let i = 0; i + RUN <= w.length; i++) s.add(w.slice(i, i + RUN).join(" ")); return s; });
  const order = pages.map((_, i) => i).sort((a, b) => Number(onSite(pages[b].url)) - Number(onSite(pages[a].url)) || a - b), holders = new Map(), out = new Array(pages.length);
  for (const i of order) {
    const same = new Map(); for (const k of runs[i]) for (const j of holders.get(k) ?? []) same.set(j, (same.get(j) ?? 0) + 1);
    let top = 0, like = null; for (const [j, n] of same) { const r = n / (runs[i].size || 1); if (r > top) { top = r; like = j; } }
    const own = 1 - top, ok = own >= OWN_MIN || onSite(pages[i].url); out[i] = { url: pages[i].url, own, percent: Math.round(own * 100), like: like === null ? null : pages[like].url, ok };
    if (ok) for (const k of runs[i]) (holders.get(k) ?? holders.set(k, []).get(k)).push(i);
  }
  return out;
}
/**
 * RR-493 (owner: "the near-copy pages: make them truly unique or merge them; never delete"). The site check calls two pages near-copies when they
 * share three quarters of their word pairs; pages already on a site passed ownShare. Of each group one page is for Google: the one earliest in a
 * fixed order (its rank, then its address), so the choice is the same every day. The others stay on the site for visitors, out of search, and
 * name the page they stand behind. → Map(url → { like, percent })
 */
export function nearCopies(pages) {
  const list = pages.map((p) => { const w = wordsOf(strip(bodyOf(p.html))); return { url: p.url, rank: p.rank ?? 99, n: w.length, pairs: likeness.pairs(w) }; }).filter((p) => p.n >= MIN_WORDS).sort((a, b) => a.rank - b.rank || (a.url < b.url ? -1 : a.url > b.url ? 1 : 0)), kept = [], out = new Map();
  for (const p of list) { let like = null, top = 0; for (const k of kept) { const r = p.n / k.n; if (r < 0.66 || r > 1.5) continue; const v = likeness(p.pairs, k.pairs); if (v > top) { top = v; like = k.url; } } if (top >= NEAR_COPY) out.set(p.url, { like, percent: Math.round(top * 100) }); else kept.push(p); }
  return out;
}
export const ownLine = (r) => (r.ok ? `${r.percent}% of its text is its own.` : `Only ${r.percent}% of its text is its own; the rest stands on ${r.like}. At least ${OWN_MIN * 100}% is needed: search engines treat such pages as copies. Add facts that are true only for this page, or leave it out.`);
