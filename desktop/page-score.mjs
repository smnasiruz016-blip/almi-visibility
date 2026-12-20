/**
 * RR-492 · ONE PAGE OR DRAFT AGAINST ONE SEARCH (WEB-12, CNT-02), AND THE BRIEF BEHIND IT (CNT-01). Pure: pages are handed in.
 *   briefOf({ keyword, pages })                    → what the pages that rank have in common, each item with the pages it came from
 *   pageScore({ keyword, url, html|draft, topics }) → { score, checks: [{ ok, line, fix, weight }], missing }
 * The score is ours: the share of the plain checks below that pass, by weight. It is not a Google score and says nothing about a position.
 * No length is asked for: Google names no preferred word count.
 */
const STOP = new Set("a an and are as at be been but by can could do does for from get had has have how i if in into is it its just like may more most my no not of on one or our out over so such than that the their them then there these they this those to too up us use very was we were what when where which who why will with would you your about after all also any because before being between both each here her him his she he only other same some through under until while".split(" "));
const decode = (s) => String(s ?? "").replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => String.fromCodePoint(Math.min(parseInt(h, 16), 0x10ffff))).replace(/&#(\d{1,7});/g, (_, d) => String.fromCodePoint(Math.min(Number(d), 0x10ffff))).replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const strip = (h) => decode(String(h ?? "").replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
/** a word without its simple plural, so "exams" meets "exam" */
const root = (w) => (w.length > 4 && /ies$/.test(w) ? `${w.slice(0, -3)}y` : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
export const wordsOf = (s) => (String(s ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(root);
export const content = (s) => wordsOf(s).filter((w) => !STOP.has(w));
export const holds = (text, phrase) => { const t = new Set(wordsOf(text)), p = content(phrase); return p.length > 0 && p.every((w) => t.has(w)); };

/** the parts of a page or of a pasted draft (HTML, or plain text with # headings; without any, the first line is the title) */
export function partsOf({ html = null, draft = null, url = null, title = null, description = null }) {
  let h = html;
  if (h === null) {
    const t = String(draft ?? "");
    if (/<(p|h1|h2|div|article)\b/i.test(t)) h = t;
    else { const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean), marked = lines.some((l) => /^#{1,4}\s/.test(l));
      h = lines.map((l, i) => { const m = /^(#{1,4})\s+(.*)$/.exec(l); const inner = (s) => esc(s).replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\)/g, '<a href="$2">$1</a>'); return m ? `<h${m[1].length}>${inner(m[2])}</h${m[1].length}>` : !marked && i === 0 && l.length <= 120 ? `<h1>${inner(l)}</h1>` : `<p>${inner(l)}</p>`; }).join("\n"); }
  }
  const all = (n) => [...h.matchAll(new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)</${n}>`, "gi"))].map((m) => strip(m[1])).filter(Boolean);
  const meta = [...h.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]).find((m) => /name\s*=\s*["']description["']/i.test(m)), body = (/<body\b[^>]*>([\s\S]*)/i.exec(h)?.[1] ?? h).replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " "), host = (() => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return null; } })();
  const links = [...body.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"'#][^"']*)["']/gi)].map((m) => { try { return new URL(decode(m[1]), url ?? "https://draft.invalid/"); } catch { return null; } }).filter((u) => u && /^https?:$/.test(u.protocol));
  const own = (u) => u.hostname === "draft.invalid" || (host && u.hostname.replace(/^www\./, "") === host);
  return { url, title: title ?? strip(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(h)?.[1] ?? "") , description: description ?? decode(/content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(meta ?? "")?.slice(1).find((x) => x !== undefined) ?? "").trim(), h1: all("h1"), heads: [...all("h2"), ...all("h3")], text: strip(body),
    internal: new Set(links.filter(own).map((u) => u.pathname)).size, external: new Set(links.filter((u) => !own(u)).map((u) => u.href)).size, noAlt: [...h.matchAll(/<img\b[^>]*>/gi)].filter((m) => !/\balt\s*=/i.test(m[0])).length };
}

/** a draft has no title tag or address yet: those checks are left out, never failed */
export function pageScore({ keyword, topics = [], isDraft = false, ...input }) {
  const p = partsOf(input), checks = [], add = (ok, weight, good, bad, fix) => checks.push({ ok, weight, line: ok ? good : bad, fix: ok ? null : fix }), k = `"${String(keyword).trim()}"`;
  const words = wordsOf(p.text), key = content(keyword), first = words.slice(0, 100), titled = !isDraft || p.title;
  if (titled) { add(holds(p.title, keyword), 3, `The title holds ${k}.`, p.title ? `The title does not hold ${k}: "${p.title}".` : "The page has no title.", `Put the words of ${k} in the title, near the start.`);
    add(p.title.length >= 10 && p.title.length <= 65, 1, `The title has ${p.title.length} characters.`, `The title has ${p.title.length} characters; search results cut long ones and short ones say little.`, "Keep the title between 10 and 65 characters.");
    add(holds(p.description, keyword), 1, `The description holds ${k}.`, p.description ? `The description does not hold ${k}.` : "The page has no description.", `Write one or two sentences that say what the page gives, with ${k} in them.`); }
  if (p.url && !isDraft) add(content(keyword).some((w) => wordsOf(decodeURIComponent(new URL(p.url).pathname).replace(/[-_/]/g, " ")).includes(w)), 1, "The address names the subject.", "The address does not name the subject.", "For a new page, choose an address with the main words. Do not change the address of a page that already ranks.");
  add(p.h1.length === 1 && holds(p.h1[0], keyword), 2, `The main heading holds ${k}.`, p.h1.length !== 1 ? `There ${p.h1.length ? `are ${p.h1.length} main headings` : "is no main heading"}.` : `The main heading does not hold ${k}: "${p.h1[0]}".`, `Use one main heading, with the words of ${k}.`);
  add(key.length > 0 && key.every((w) => first.includes(w)), 2, "The first lines name the subject.", `The first 100 words do not name ${k}.`, "Answer the search in the first lines.");
  add(p.heads.some((h) => holds(h, keyword) || content(h).some((w) => key.includes(w))), 1, "A subheading names the subject.", "No subheading names the subject.", "Add a subheading that uses the main words where it is natural.");
  add(p.heads.length >= 2, 1, `${p.heads.length} subheadings.`, "The text has fewer than two subheadings.", "Break the text into parts with subheadings.");
  add(p.internal >= 3, 1, `${p.internal} links to your own pages.`, `${p.internal} link${p.internal === 1 ? "" : "s"} to your own pages.`, "Link to at least three of your own pages on near subjects.");
  add(p.external >= 1, 1, `${p.external} outside source${p.external === 1 ? "" : "s"} linked.`, "No outside source is linked.", "Link the source of each fact and number.");
  add(p.noAlt === 0, 1, "Every image has alt text.", `${p.noAlt} image${p.noAlt === 1 ? " has" : "s have"} no alt text.`, "Describe each image in a few words.");
  const most = words.length >= 100 ? [...words.filter((w) => !STOP.has(w) && w.length > 2).reduce((m, w) => m.set(w, (m.get(w) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0] : null, share = most ? most[1] / words.length : 0;
  add(share <= 0.06, 2, "No word is repeated too often.", `"${most?.[0]}" is ${Math.round(share * 100)}% of the text (${most?.[1]} times).`, "Say it once where it matters, then write naturally. Search engines treat stuffing as spam.");
  const want = topics.map((t) => (typeof t === "string" ? t : t.topic)).filter(Boolean).slice(0, 25), missing = want.filter((t) => !holds(p.text, t));
  if (want.length) { const got = want.length - missing.length; checks.push({ ok: missing.length === 0, weight: 6, part: got / want.length, line: `${got} of ${want.length} subjects that the leading pages cover are in the text.`, fix: missing.length ? `Cover what is true and useful for your reader: ${missing.slice(0, 12).join(", ")}.` : null }); }
  const total = checks.reduce((s, c) => s + c.weight, 0), got = checks.reduce((s, c) => s + c.weight * (c.part ?? (c.ok ? 1 : 0)), 0);
  return { keyword, score: Math.round((100 * got) / total), checks, missing, words: words.length, subjects: want.length };
}

const PLACE = /^(home|menu|contact( us)?|about( us)?|privacy.*|terms.*|cookies?.*|related.*|share.*|newsletter|subscribe.*|sign ?(in|up)|log ?in|search|comments?|references|sources?|table of contents|contents)$/i;
export function briefOf({ keyword, pages, max = 25 }) {
  const read = pages.map((p) => ({ url: p.url, ...partsOf({ html: p.html, url: p.url }) })).filter((p) => p.text.length > 200), key = new Set(content(keyword)), at = new Map();
  for (const p of read) {
    const w = wordsOf(p.text), seen = new Map();
    for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= w.length; i++) { const g = w.slice(i, i + n); if (STOP.has(g[0]) || STOP.has(g[n - 1]) || g.some((x) => /^\d+$/.test(x) || x.length < 3) || (n === 1 && g[0].length < 5) || g.every((x) => key.has(x))) continue; const t = g.join(" "); seen.set(t, (seen.get(t) ?? 0) + 1); }
    for (const [t, c] of seen) if (c >= 2) { const x = at.get(t) ?? { topic: t, count: 0, pages: [] }; x.count += c; x.pages.push(p.url); at.set(t, x); }
  }
  const need = Math.max(2, Math.ceil(read.length * 0.4)), common = [...at.values()].filter((t) => t.pages.length >= need).sort((a, b) => b.pages.length - a.pages.length || b.topic.split(" ").length - a.topic.split(" ").length || b.count - a.count), topics = [];
  for (const t of common) { if (topics.length >= max) break; if (!topics.some((x) => ` ${x.topic} `.includes(` ${t.topic} `) || ` ${t.topic} `.includes(` ${x.topic} `))) topics.push(t); }
  const heads = new Map(); for (const p of read) for (const h of p.heads) { if (PLACE.test(h) || h.length < 8 || h.length > 120) continue; const id = content(h).sort().join(" "); if (!id) continue; const x = heads.get(id) ?? { heading: h, pages: [] }; if (!x.pages.includes(p.url)) x.pages.push(p.url); heads.set(id, x); }
  const all = [...heads.values()].sort((a, b) => b.pages.length - a.pages.length), isQ = (h) => /\?$/.test(h.heading) || /^(what|how|why|when|where|who|which|can|is|are|do|does|should)\b/i.test(h.heading);
  return { keyword, read: read.map((p) => ({ url: p.url, title: p.title, words: wordsOf(p.text).length, headings: p.heads.length })), topics, headings: all.filter((h) => !isQ(h)).slice(0, 20), questions: all.filter(isQ).slice(0, 20) };
}
