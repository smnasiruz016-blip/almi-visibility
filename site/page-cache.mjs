/**
 * 🔴 RR-474 item 14 · AN OFFICIAL PAGE IS READ ONCE A WEEK, WHATEVER PRODUCT ASKS. The same government, regulator or test-owner page is the
 * source of facts for many products and questions; every run used to read it again. A page that was read is kept in the shared store for
 * `days` (its address, title, first heading, text and the day it was read — the fact still carries that day). A page that could NOT be read
 * is never kept: it is tried again. The text is a public official page's; nothing of a visitor or a client is here.
 */
import { createHash } from "node:crypto";

export const PAGE_CACHE = Object.freeze({ maxText: 120000, prefix: "av:page:" });
const keyOf = (url) => `${PAGE_CACHE.prefix}${createHash("sha256").update(String(url)).digest("hex").slice(0, 40)}`;

/** a reader whose whole pages are kept; `requests()` still counts only real requests */
export function cachedPages(reader, { kv = null, days = 7 } = {}) {
  if (!reader || !kv) return reader;
  return { ...reader,
    read: async (url, ...rest) => {
      try { const [v] = await kv.run([["GET", keyOf(url)]]); const p = v ? JSON.parse(v) : null; if (p?.ok && typeof p.text === "string") return { links: [], ...p, cached: true }; } catch { /* read it */ }
      const page = await reader.read(url, ...rest);
      if (page?.ok && typeof page.text === "string" && page.text.length <= PAGE_CACHE.maxText) {
        try { await kv.run([["SET", keyOf(url), JSON.stringify({ ok: true, url: page.url, title: page.title ?? null, h1: page.h1 ?? null, text: page.text, checkedOn: page.checkedOn ?? null }), "EX", days * 86400]]); } catch { /* read again next time */ }
      }
      return page;
    } };
}
