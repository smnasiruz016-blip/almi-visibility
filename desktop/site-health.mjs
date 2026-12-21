/**
 * RR-492 · THE WHOLE-SITE CHECKS the audit of 20 Dec 2026 proved were missed (WEB-01…07, 10, 11, 14). Each finding names its severity, the
 * pages, and the fix. Pure: it reads what the site reader already fetched; nothing is fetched here.
 *   siteHealth({ start, raw, sitemapUrls, statuses, chains, blocked, complete }) → { issues, pages, complete, note }
 *   raw: [{ url, html, xRobots, links, rendered }] — every page that answered 200, the noindex ones too.
 */
import { assessPage } from "../src/audit/accessibility.mjs";
import { viewportOf } from "../src/audit/mobile-readiness.mjs";
import { createHash } from "node:crypto";
export const SEVERITY = Object.freeze({ high: 0, medium: 1, low: 2 });
const decode = (s) => String(s ?? "").replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => String.fromCodePoint(Math.min(parseInt(h, 16), 0x10ffff))).replace(/&#(\d{1,7});/g, (_, d) => String.fromCodePoint(Math.min(Number(d), 0x10ffff))).replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const attrs = (tag) => Object.fromEntries([...String(tag).matchAll(/([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)].map((m) => [m[1].toLowerCase(), decode(m[2] ?? m[3] ?? m[4])]));
const tagsOf = (html, name) => [...String(html).matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map((m) => attrs(m[0]));
const textOf = (h) => decode(String(h ?? "").replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const words = (s) => String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
export const keyOf = (u, base) => { try { const x = new URL(u, base); if (!/^https?:$/.test(x.protocol)) return null; return `${x.origin}${x.pathname.replace(/\/+$/, "")}${x.search}`; } catch { return null; } };

/** the facts of one page the site-wide checks need */
export function pageFacts({ url, html, xRobots = null, links = [], rendered = false }) {
  const h = String(html ?? "").replace(/<!--[\s\S]*?-->/g, " "), metas = tagsOf(h, "meta"), linkTags = tagsOf(h, "link");
  const metaRobots = metas.filter((m) => /^(robots|googlebot)$/i.test(m.name ?? "")).map((m) => m.content ?? "").join(",");
  const body = /<body\b[^>]*>([\s\S]*)/i.exec(h)?.[1] ?? h, main = textOf(body.replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " "));
  const inHeader = /\b(noindex|none)\b/i.test(String(xRobots ?? "").split(",").filter((p) => !/^\s*(?!googlebot\b)[a-z-]*bot\s*:/i.test(p)).join(","));
  return {
    url, key: keyOf(url), rendered, links: [...new Set(links.map((l) => keyOf(l, url)).filter(Boolean))],
    title: textOf(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(h)?.[1] ?? ""), description: (metas.find((m) => /^description$/i.test(m.name ?? ""))?.content ?? "").trim(),
    h1: [...h.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => textOf(m[1])),
    canonicals: linkTags.filter((l) => /^canonical$/i.test(l.rel ?? "") && l.href).map((l) => l.href),
    alternates: linkTags.filter((l) => /\balternate\b/i.test(l.rel ?? "") && l.hreflang && l.href).map((l) => ({ code: l.hreflang.trim(), href: l.href })),
    noindex: inHeader ? "header" : /\b(noindex|none)\b/i.test(metaRobots) ? "meta" : null,
    words: words(main),
    needsScript: !rendered && words(textOf(body)).length < 30 && /<script\b[^>]*\bsrc=|<script\b[^>]*type=["']module/i.test(h),
    mixed: /^https:/i.test(url) ? [...new Set([...h.matchAll(/<(?:img|script|iframe|source|video|audio)\b[^>]*\bsrc\s*=\s*["'](http:\/\/[^"']+)/gi)].map((m) => decode(m[1])))] : [],
    access: accessFaults(h),
    images: [...new Set(tagsOf(h, "img").map((i) => { try { return i.src && !/^data:/i.test(i.src) ? new URL(i.src, url).href : null; } catch { return null; } }).filter(Boolean))].slice(0, 50),
  };
}

/** RR-493 WEB-14 · what a program can count in the page's own code for people who use a screen reader, a keyboard or zoom → [words] (colour and focus need a person) */
export function accessFaults(html) {
  const a = assessPage(html).machine, out = [], n = (k, one, many) => { if (k) out.push(k === 1 ? `1 ${one}` : `${k} ${many}`); }, h = String(html).replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  n(a["link-name"], "link with no words", "links with no words"); n(a["button-name"], "button with no words", "buttons with no words"); n(a["frame-name"], "frame with no title", "frames with no title");
  const named = new Set(tagsOf(h, "label").map((l) => l.for).filter(Boolean)), inside = [...h.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label\s*>/gi)].flatMap((m) => ["input", "select", "textarea"].flatMap((t) => m[1].match(new RegExp(`<${t}\\b[^>]*>`, "gi")) ?? [])).length;
  const bare = ["input", "select", "textarea"].flatMap((t) => tagsOf(h, t)).filter((f) => !/^(?:hidden|submit|button|reset|image)$/i.test(f.type ?? "") && !(f["aria-label"] || f["aria-labelledby"] || f.title) && !(f.id && named.has(f.id))).length - inside; n(Math.max(0, bare), "form field with no label", "form fields with no label");
  const levels = [...h.matchAll(/<h([1-6])\b/gi)].map((m) => Number(m[1])), jump = levels.findIndex((l, i) => i > 0 && l > levels[i - 1] + 1); if (jump > 0) out.push(`a heading jumps from level ${levels[jump - 1]} to ${levels[jump]}`);
  if (viewportOf(h).zoomRestricted) out.push("it stops people from zooming in"); return out;
}
/** how alike two texts are, 0 to 1: shared word pairs (Dice), counted with repeats */
export function likeness(a, b) {
  const pairs = (w) => { const m = new Map(); for (let i = 0; i + 1 < w.length; i++) { const k = `${w[i]} ${w[i + 1]}`; m.set(k, (m.get(k) ?? 0) + 1); } return m; };
  const A = a instanceof Map ? a : pairs(a), B = b instanceof Map ? b : pairs(b); let same = 0, nA = 0, nB = 0;
  for (const n of A.values()) nA += n; for (const [k, n] of B) { nB += n; same += Math.min(n, A.get(k) ?? 0); }
  return nA + nB ? (2 * same) / (nA + nB) : 0;
}
likeness.pairs = (w) => { const m = new Map(); for (let i = 0; i + 1 < w.length; i++) { const k = `${w[i]} ${w[i + 1]}`; m.set(k, (m.get(k) ?? 0) + 1); } return m; };
export const NEAR_COPY = 0.75, MIN_WORDS = 40;

/** one hreflang code: null when right, else what is wrong (Google: ISO 639-1 language, optional script, optional ISO 3166-1 region) */
export function codeFault(code) {
  if (/^x-default$/i.test(code)) return null;
  const m = /^([a-z]{2})(?:-([a-z]{4}))?(?:-([a-z]{2}))?$/i.exec(code);
  if (!m) return `"${code}" is not a language code search engines read (use a form like "en" or "en-GB")`;
  const name = (type, c) => { try { return new Intl.DisplayNames(["en"], { type, fallback: "none" }).of(c); } catch { return undefined; } };
  if (!name("language", m[1].toLowerCase())) return `"${m[1]}" is not a language`;
  const region = m[3]?.toUpperCase(); if (!region) return null;
  if (region === "UK") return `"${code}" is wrong: the code for the United Kingdom is GB, so write "${m[1].toLowerCase()}-GB"`;
  if (["EU", "UN", "EZ", "ZZ", "QO"].includes(region) || !name("region", region)) return `"${code}" is wrong: "${region}" is not a country`;
  return null;
}

/** every language-link fault of the pages read */
export function hreflangFaults(facts) {
  const by = new Map(facts.map((f) => [f.key, f])), out = [];
  for (const f of facts) {
    if (!f.alternates.length) continue;
    for (const a of f.alternates) {
      const bad = codeFault(a.code); if (bad) out.push({ kind: "code", url: f.url, line: `${f.url}: ${bad}` });
      const to = by.get(keyOf(a.href, f.url)); if (!to || to.key === f.key) continue;
      if (!to.alternates.some((b) => keyOf(b.href, to.url) === f.key)) out.push({ kind: "return", url: f.url, line: `${f.url} points to ${to.url} (${a.code}), but that page does not point back` });
    }
    if (!f.alternates.some((a) => keyOf(a.href, f.url) === f.key)) out.push({ kind: "self", url: f.url, line: `${f.url} lists other languages but not itself` });
    if (!f.alternates.some((a) => /^x-default$/i.test(a.code))) out.push({ kind: "default", url: f.url, line: `${f.url} has no x-default line` });
  }
  return out;
}

const STOP = new Set("a an and are as at be by can do does for from how i in is it my of on or our that the this to what when where which who why will with you your".split(" "));
const topic = (f) => new Set(words(`${f.title} ${f.h1.join(" ")}`).filter((w) => w.length > 2 && !STOP.has(w)));
/** pages whose subject is closest to this one, with the words to use as the link */
export function linkIdeas(target, facts, max = 5) {
  const t = topic(target), anchor = target.h1.find(Boolean) ?? target.title;
  if (!t.size || !anchor) return [];
  return facts.filter((f) => f.key !== target.key && !f.noindex && !f.links.includes(target.key)).map((f) => { const own = topic(f), body = new Set(f.words); let n = 0; for (const w of t) n += own.has(w) ? 2 : body.has(w) ? 1 : 0; return { from: f.url, to: target.url, anchor, n }; }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.from.localeCompare(b.from)).slice(0, max);
}

export function siteHealth({ start, raw = [], sitemapUrls = [], statuses = new Map(), chains = [], blocked = [], complete = true }) {
  const facts = raw.map(pageFacts), by = new Map(facts.map((f) => [f.key, f])), open = facts.filter((f) => !f.noindex && !f.needsScript), issues = [], listed = new Set([...sitemapUrls].map((u) => keyOf(u)).filter(Boolean)), home = keyOf(start);
  const add = (id, severity, what, fix, lines, extra = {}) => { if (lines.length) issues.push({ id, severity, what, fix, count: lines.length, lines: lines.slice(0, 200), ...extra }); };
  const statusOf = (k) => (by.has(k) ? 200 : statuses.get(k) ?? null);

  add("needs-script", "high", "Pages that are empty until JavaScript runs", "Ask your developer to send the text in the page itself (server rendering). Most AI assistants read only that.", [...facts.filter((f) => f.needsScript).map((f) => f.url), ...facts.filter((f) => f.rendered).map((f) => `${f.url} (read here after JavaScript ran)`)]);
  add("noindex-header", "high", "Pages hidden from search by a server setting", "Remove \"noindex\" from the X-Robots-Tag header on the server if people should find these pages.", facts.filter((f) => f.noindex === "header").map((f) => f.url));
  add("noindex-sitemap", "medium", "Pages in your sitemap that are hidden from search", "Either remove \"noindex\" from the page, or take its address out of the sitemap.", facts.filter((f) => f.noindex && listed.has(f.key)).map((f) => `${f.url} (${f.noindex === "header" ? "X-Robots-Tag header" : "robots meta tag"})`));
  add("blocked-sitemap", "medium", "Pages in your sitemap that robots.txt blocks", "Allow them in robots.txt, or take them out of the sitemap.", blocked.filter((b) => listed.has(keyOf(b.url))).map((b) => `${b.url}${b.rule ? ` (robots.txt line: "${b.rule}")` : ""}`));
  add("dead-sitemap", "high", "Addresses in your sitemap that do not open", "Take them out of the sitemap, or bring the pages back.", [...listed].filter((k) => { const s = statusOf(k); return s !== null && (s === 0 || s >= 400); }).map((k) => `${k} (${statusOf(k) || "no answer"})`));
  add("moved-sitemap", "low", "Addresses in your sitemap that move to another page", "Put the final address in the sitemap instead.", chains.filter((c) => listed.has(keyOf(c.start)) && !c.loop && c.status === 200).map((c) => `${c.start} → ${c.final}`));
  const from = (c) => (c.from?.length ? ` — linked from ${c.from.slice(0, 3).join(", ")}${c.from.length > 3 ? ` and ${c.from.length - 3} more` : ""}` : "");
  add("loop", "high", "Links that go round in a circle and never open", "Fix the redirect so the address leads to one final page.", chains.filter((c) => c.loop).map((c) => `${c.start}${from(c)}`));
  add("chain", "medium", "Links that jump through two or more redirects", "Link straight to the final address.", chains.filter((c) => !c.loop && c.hops.length > 1).map((c) => `${c.start} → ${c.hops.length} jumps → ${c.final}${from(c)}`));

  const group = (pick) => { const m = new Map(); for (const f of open) { const v = pick(f); if (!v) continue; const k = v.toLowerCase(); m.set(k, [...(m.get(k) ?? []), f]); } return [...m.values()].filter((x) => x.length > 1).map((x) => `"${pick(x[0]).slice(0, 80)}": ${x.map((f) => f.url).join(", ")}`); };
  add("same-title", "high", "Pages that share the same title", "Give each page its own title that says what only that page offers.", group((f) => f.title));
  add("same-description", "medium", "Pages that share the same description", "Write one description for each page.", group((f) => f.description));
  const pairs = new Map(open.map((f) => [f.key, likeness.pairs(f.words)])), copies = [], long = open.filter((f) => f.words.length >= MIN_WORDS);
  for (let i = 0; i < long.length; i++) for (let j = i + 1; j < long.length; j++) {
    const a = long[i], b = long[j], ratio = a.words.length / b.words.length; if (ratio < 0.66 || ratio > 1.5) continue;
    if (keyOf(a.canonicals[0] ?? "", a.url) === b.key || keyOf(b.canonicals[0] ?? "", b.url) === a.key) continue; // already told apart
    const like = likeness(pairs.get(a.key), pairs.get(b.key)); if (like >= NEAR_COPY) copies.push({ a, b, like });
  }
  add("near-copy", "high", "Pages with almost the same text", "Join them into one page, or write what is different about each. If both must stay, point the canonical of one to the other.", copies.sort((x, y) => y.like - x.like).map((c) => `${c.a.url} and ${c.b.url}: ${Math.round(c.like * 100)}% the same`));
  const canon = [];
  for (const f of open) {
    if (f.canonicals.length > 1) { canon.push(`${f.url}: has ${f.canonicals.length} canonical links; keep one`); continue; }
    if (!f.canonicals.length) continue; // "no canonical" is the SEO check's own line
    const k = keyOf(f.canonicals[0], f.url), s = k && statusOf(k), to = k && by.get(k);
    if (!k) canon.push(`${f.url}: its canonical cannot be read`);
    else if (new URL(k).hostname.replace(/^www\./, "") !== new URL(f.url).hostname.replace(/^www\./, "")) canon.push(`${f.url}: its canonical points to another site (${k})`);
    else if (s === 0 || s >= 400) canon.push(`${f.url}: its canonical points to ${k}, which does not open (${s || "no answer"})`);
    else if (to?.noindex) canon.push(`${f.url}: its canonical points to ${to.url}, which is hidden from search`);
    else if (to && to.key !== f.key && f.words.length >= MIN_WORDS && likeness(f.words, to.words) < 0.5) canon.push(`${f.url}: its canonical points to ${to.url}, a different page, so search engines may drop this one`);
  }
  add("canonical-wrong", "high", "Pages whose canonical link is wrong", "Set each page's canonical link to its own address, unless it really is a copy.", canon);

  const lang = hreflangFaults(facts), langOf = (kind) => lang.filter((x) => x.kind === kind).map((x) => x.line);
  add("lang-code", "high", "Language links with a wrong code", "Correct the code. Search engines ignore the line until then.", langOf("code"));
  add("lang-return", "high", "Language links that are not returned", "Add the matching line on the other page. Without it both lines are ignored.", langOf("return"));
  add("lang-self", "medium", "Language versions that leave themselves out", "On each version, also add a line for the page itself.", langOf("self"));
  add("lang-default", "low", "Language versions with no default page", "Add one line with hreflang=\"x-default\" for visitors of any other language.", langOf("default"));
  add("mixed", "medium", "Secure pages that load files over http", "Change these addresses to https.", facts.filter((f) => f.mixed.length).map((f) => `${f.url}: ${f.mixed.slice(0, 3).join(", ")}`));

  add("access", "medium", "Pages that are hard to use with a screen reader, a keyboard or zoom", "Give each of these a name in words (a label, a title or aria-label), keep headings in order, and allow zoom. Colour contrast and keyboard order are not counted here: a person must try them.", open.filter((f) => f.access.length).map((f) => `${f.url}: ${f.access.join(", ")}`));

  /* links into each page, and how many clicks it is from the home page */
  const into = new Map(facts.map((f) => [f.key, 0])), depth = new Map([[home, 0]]), queue = [home]; const moved = new Map(chains.filter((c) => c.status === 200).map((c) => [keyOf(c.start), keyOf(c.final)])), real = (k) => moved.get(k) ?? k;
  for (const f of facts) for (const t of new Set(f.links.map(real))) if (t !== f.key && into.has(t)) into.set(t, into.get(t) + 1);
  while (queue.length) { const k = queue.shift(); for (const t of (by.get(k)?.links ?? []).map(real)) if (by.has(t) && !depth.has(t)) { depth.set(t, depth.get(k) + 1); queue.push(t); } }
  if (complete) {
    const orphans = open.filter((f) => f.key !== home && into.get(f.key) === 0), ideas = orphans.slice(0, 20).flatMap((f) => linkIdeas(f, open));
    add("orphan", "high", "Pages no other page links to", "Link to each one from pages on the same subject.", orphans.map((f) => f.url), { ideas });
    add("deep", "low", "Pages more than three clicks from your home page", "Link to them from a page closer to the home page.", open.filter((f) => (depth.get(f.key) ?? 0) > 3).map((f) => `${f.url} (${depth.get(f.key)} clicks)`));
  }
  issues.sort((a, b) => SEVERITY[a.severity] - SEVERITY[b.severity] || b.count - a.count || a.id.localeCompare(b.id));
  return { issues, complete, read: facts.length, note: complete ? null : "Not every page could be read, so pages with no links to them are not listed.",
    pages: facts.map((f) => ({ url: f.url, noindex: f.noindex, linksIn: into.get(f.key) ?? 0, clicks: depth.get(f.key) ?? null, images: f.images, words: f.words.length, mark: createHash("sha1").update(f.words.join(" ")).digest("base64url").slice(0, 12) /* RR-493: changes when the page's text does */ })) };
}

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** a sitemap of every page that opens and may be shown, with the images on it; the standard's limit is 50,000 addresses */
export function sitemapXml(pages) {
  const ok = pages.filter((p) => !p.noindex).slice(0, 50_000), img = ok.some((p) => p.images?.length);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${img ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : ""}>\n${ok.map((p) => `  <url><loc>${xml(p.url)}</loc>${(p.images ?? []).map((i) => `<image:image><image:loc>${xml(i)}</image:loc></image:image>`).join("")}</url>`).join("\n")}\n</urlset>`;
}

/** the robots.txt line that decides for one bot: its own group, else "*" → { allowed, line, group } (longest path wins, Allow wins a tie) */
export function robotsLine(txt, bot, path = "/") {
  const groups = []; let cur = null, agent = false;
  for (const raw of String(txt ?? "").split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i.exec(raw.replace(/#.*$/, "")); if (!m) continue; const k = m[1].toLowerCase();
    if (k === "user-agent") { if (!agent) groups.push(cur = { agents: [], rules: [] }); cur.agents.push(m[2].toLowerCase()); agent = true; continue; }
    agent = false; if (cur && m[2]) cur.rules.push({ allow: k === "allow", path: m[2], line: raw.trim() });
  }
  const own = groups.filter((g) => g.agents.includes(bot.toLowerCase())), used = own.length ? own : groups.filter((g) => g.agents.includes("*")); let best = null;
  for (const r of used.flatMap((g) => g.rules)) { const re = new RegExp(`^${r.path.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*").replace(/\\\$$/, "$")}`); if (re.test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r; }
  return { allowed: !best || best.allow, line: best && !best.allow ? best.line : null, group: own.length ? bot : "*" };
}
/** AI programs a site may want to let in, what each does, and what blocking it costs */
export const AI_BOTS = Object.freeze([
  ["OAI-SearchBot", "ChatGPT search", true], ["GPTBot", "OpenAI model training", false], ["ChatGPT-User", "ChatGPT when a person asks it to open a page", true],
  ["Claude-SearchBot", "Claude search", true], ["ClaudeBot", "Anthropic model training", false], ["Claude-User", "Claude when a person asks it to open a page", true],
  ["PerplexityBot", "Perplexity search", true], ["Google-Extended", "Gemini training and grounding (not Google Search)", false],
].map(([bot, what, search]) => Object.freeze({ bot, what, search })));
export const aiBotAccess = (robotsTxt, path = "/") => AI_BOTS.map((b) => ({ ...b, ...robotsLine(robotsTxt, b.bot, path) }));
