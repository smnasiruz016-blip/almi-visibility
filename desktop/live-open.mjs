/**
 * RR-493 · A PAGE IS LIVE ONLY WHEN ITS ADDRESS OPENS. Four pages of one client were written to the site's repository, merged and counted live,
 * while the site had no route for their folder: all four answered 404 and nobody was told. So each page counted live is opened at its own
 * address; one that answers "not here" is not counted, not sent to the search engines, and is named with what to do.
 *   openPages({ urls, fetchImpl })  → { [url]: { status, on } }   status 0 = no answer (the line was down: nothing is decided from that)
 *   isShut(record, seen)            → true only when the address itself said the page is not there
 *   shutLine(urls)                  → the sentence for the client, or null
 */
export const SHUT = new Set([404, 410]);
export async function openPages({ urls, fetchImpl = fetch, now = () => new Date().toISOString(), max = 400, atOnce = 5, timeoutMs = 20000 }) {
  const list = [...new Set(urls)].slice(0, max), out = {}; let next = 0;
  const one = async (url, method) => { const r = await fetchImpl(url, { method, redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; AlmiVisibility)", "cache-control": "no-cache" }, signal: AbortSignal.timeout(timeoutMs) }); await r.body?.cancel?.().catch(() => {}); return r.status; };
  await Promise.all(Array.from({ length: Math.min(atOnce, list.length) }, async () => {
    while (next < list.length) {
      const url = list[next++]; let status = 0;
      /* HEAD first (no page is downloaded); a server that answers HEAD badly is asked for the page itself before anything is said about it */
      try { status = await one(url, "HEAD"); if (status >= 400) status = await one(url, "GET"); } catch { status = 0; }
      out[url] = { status, on: now() };
    }
  }));
  return out;
}
const addressOf = (r) => r?.live || r?.url;
export const isShut = (record, seen) => SHUT.has(seen?.[addressOf(record)]?.status);
export const shutLine = (urls) => (!urls?.length ? null : `${urls.length} page${urls.length === 1 ? " is" : "s are"} in your site's files but ${urls.length === 1 ? "does" : "do"} not open for visitors (page not found): ${urls.slice(0, 6).map((u) => { try { return new URL(u).pathname; } catch { return u; } }).join(", ")}${urls.length > 6 ? ` and ${urls.length - 6} more` : ""}. ${urls.length === 1 ? "It is" : "They are"} not counted as live. Your site needs to show the folder these pages are in: ask the person who built it, or choose another folder in Publish settings.`);
