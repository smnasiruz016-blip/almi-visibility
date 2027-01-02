/**
 * SEARCH EVERYWHERE OPTIMIZATION (owner, 2 Jan 2027) · one free screen over the nine places people search: what Visibility measured for each on
 * the client's own pages, the first thing to fix, and the screen that does the work.
 *   SEO · AEO · GEO   the last check of the site (features.mjs), nothing read again
 *   LLMO              can a language model read and quote the page: text without JavaScript, FAQ markup that says what the page says, one plain
 *                     sentence that says what this is, a date
 *   SXO               from the result to the page: the answer time, a page made for phones, a heading that keeps the title's promise
 *   ASO               the store listings the site links to (Apple and the Microsoft Store read free; Google Play costs a cent, so it is not read here)
 *   VSEO · SOCIAL     the videos, the share cards and the profiles on the site
 *   LOCAL             the business facts on the site
 * Reads at most five pages of the client's own site, robots.txt obeyed, and one public store page per linked app. Nothing is bought, posted or
 * changed. A kind with nothing to measure says so: it never counts as good.
 */
import { createRobotsCache } from "../src/crawl/robots.mjs";
import { USER_AGENT } from "./user-agent.mjs";
import { parseStoreLink, appleListingOf, msListingOf, msPageUrl, lookupUrl, listingScore, STORES } from "./aso.mjs";
import { videosOf, videoLines, ldNodes, typed } from "./seo-more.mjs";
import { faqDiff } from "./site-scan.mjs";
import { linesScore } from "./tech-seo.mjs";

export const EVERYWHERE_JOB = Object.freeze({ title: "Search Everywhere Optimization", does: "Checks in one go how easy you are to find in the nine places people search: Google and Bing, direct answers, AI assistants, language models, the page itself, app stores, video, social networks and maps.", youGet: "One list with what was measured for each place, the first thing to fix, and the screen that does the work.", time: "About half a minute. Free: it reads up to five of your own pages." });
/** [id, short, name, what it means, the screen that goes deeper] — "aeo", "geo" and "seo-check" are cards, the others are kinds of SEO */
export const NINE = Object.freeze([
  ["seo", "SEO", "Google and Bing", "be found in search results", "SEO check, Technical SEO, Rank tracking"],
  ["aeo", "AEO", "Direct answers", "be the answer itself", "Answer engines"],
  ["geo", "GEO", "AI assistants", "be named and cited by ChatGPT, Claude, Perplexity and Gemini", "AI search, AI search visibility"],
  ["llmo", "LLMO", "Language models", "be read and quoted correctly", "this screen"],
  ["sxo", "SXO", "The page after the click", "be fast and keep the promise of the result", "this screen, Technical SEO"],
  ["aso", "ASO", "App stores", "be found in the stores", "App stores (ASO)"],
  ["vseo", "VSEO", "Video", "be found on YouTube and in video results", "YouTube advice, Video"],
  ["social", "Social SEO", "Social networks", "be found and look right when shared", "Social networks, TikTok & Instagram"],
  ["local", "Local SEO", "Maps and nearby", "be found near your customers", "Local SEO"],
].map(([id, short, name, means, where]) => Object.freeze({ id, short, name, means, where })));
/** web.dev: a good time to first byte is 0.8 seconds or less */
export const TTFB = Object.freeze({ goodMs: 800, source: "web.dev: Time to First Byte, https://web.dev/articles/ttfb, checked 2027-01-02" });
const PAGES = 5, STORE_LINKS = 3;

const clean = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
const signs = (t) => String(t ?? "").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const good = (line) => ({ ok: true, line }), note = (line) => ({ ok: null, line }), unread = (line) => ({ ok: null, line, unread: true }); /* unread: there is something to measure and it could not be read: never shown as "nothing to measure" */
const fix = (line, solution, ready = []) => ({ ok: false, line, problem: line, solution, ready });
const some = (list) => `${list.slice(0, 3).join(", ")}${list.length > 3 ? ` and ${list.length - 3} more` : ""}`;
const pathOf = (u) => { try { return new URL(u).pathname; } catch { return u; } };
const metaOf = (html, name) => { const tag = (html.match(/<meta\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi) ?? []).find((m) => new RegExp(`\\b(?:name|property)=["']?${name}["'\\s/>]`, "i").test(m)); return clean(signs(/\bcontent=(["'])([\s\S]*?)\1/i.exec(tag ?? "")?.[2])); };
const between = (html, tag) => clean(signs((new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i").exec(html)?.[1] ?? "").replace(/<[^>]+>/g, " ")));
export const textOf = (html) => clean(signs(String(html ?? "").replace(/<head\b[\s\S]*?<\/head>|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<noscript\b[\s\S]*?<\/noscript>|<template\b[\s\S]*?<\/template>/gi, " ").replace(/<[^>]+>/g, " ")));
const STOP = new Set("a an and are at best by for free from get how in is it my new of on or our the this to what when where which who why with you your".split(" "));
const wordsOf = (t) => (clean(t).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((w) => !STOP.has(w));
const linksIn = (html, base) => [...String(html).matchAll(/<a\b[^>]*?\bhref=(["'])([^"']+)\1/gi)].flatMap((m) => { try { return [new URL(signs(m[2]), base).href]; } catch { return []; } });

/** LLMO · pages: [{ url, html }], brand: the product's name */
export function llmoLines(pages, { brand = "" } = {}) {
  const out = [], thin = pages.filter((p) => wordsOf(textOf(p.html)).length < 40), faq = pages.flatMap((p) => faqDiff(p.html).map((d) => `${pathOf(p.url)}: ${d}`));
  out.push(thin.length ? fix(`${thin.length} of ${pages.length} pages hold almost no text until JavaScript runs: ${some(thin.map((p) => pathOf(p.url)))}.`, "Send the page's text in its HTML (server rendering). Most AI readers do not run JavaScript, so they see an empty page.") : good(`All ${pages.length} pages read hold their text without JavaScript.`));
  const marked = pages.filter((p) => ldNodes(p.html).some((n) => typed(n, /^FAQPage$/)));
  if (marked.length) out.push(faq.length ? fix(`The FAQ markup and the page say different things in ${faq.length} ${faq.length === 1 ? "place" : "places"}: ${faq.slice(0, 2).join("; ")}.`, "Make the markup say word for word what the page shows; a model that reads both trusts neither.") : good(`The FAQ markup says what the page shows (${marked.length} ${marked.length === 1 ? "page" : "pages"}).`));
  else out.push(note("No FAQ markup on the pages read, so there is nothing to compare."));
  const home = pages[0], name = clean(brand).toLowerCase(), opening = `${metaOf(home.html, "description")}. ${textOf(home.html).split(" ").slice(0, 400).join(" ")}`.toLowerCase();
  if (name) { const at = opening.indexOf(`${name} is `) >= 0 || new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} (?:helps|lets|gives|makes|checks|offers|teaches|finds)\\b`).test(opening);
    out.push(at ? good(`Your home page says in one sentence what ${clean(brand)} is.`) : fix(`Your home page has no sentence of the form "${clean(brand)} is …" near the top.`, "Write one plain sentence near the top: your name, what it is, and for whom. It is the sentence a model quotes when asked about you.")); }
  const undated = pages.filter((p) => pathOf(p.url) !== "/" && !/<time\b|"dateModified"|"datePublished"|\b(?:last )?(?:checked|updated|published|reviewed|read)\b[^<]{0,40}\b20\d\d\b/i.test(p.html)), inner = pages.filter((p) => pathOf(p.url) !== "/");
  if (inner.length) out.push(undated.length ? fix(`${undated.length} of ${inner.length} inner pages show no date: ${some(undated.map((p) => pathOf(p.url)))}.`, "Show when the page was last checked or updated, and put dateModified in its markup. Only a real date: change it when the facts were looked at again.") : good("Every inner page read says when it was written or checked."));
  return out;
}

/** SXO · pages: [{ url, html, ms }] */
export function sxoLines(pages, { tech = null } = {}) {
  const out = [], slow = pages.filter((p) => p.ms > TTFB.goodMs), middle = [...pages].map((p) => p.ms).sort((a, b) => a - b)[Math.floor(pages.length / 2)];
  out.push(slow.length * 2 > pages.length ? fix(`${slow.length} of ${pages.length} pages needed more than ${TTFB.goodMs} ms before the first answer (the middle one ${middle} ms), measured from this computer.`, `Aim for ${TTFB.goodMs} ms or less: cache your pages, or ask your host. Your own internet line is part of this number. Source: ${TTFB.source}.`) : good(`Your pages start to answer in ${middle} ms (the middle of ${pages.length}; ${TTFB.goodMs} ms or less is good), measured from this computer.`));
  const noPhone = pages.filter((p) => !/width\s*=\s*device-width/i.test(metaOf(p.html, "viewport")));
  out.push(noPhone.length ? fix(`${noPhone.length} of ${pages.length} pages are not set up for phones: ${some(noPhone.map((p) => pathOf(p.url)))}.`, "Add the viewport line to the page's head.", [{ kind: "code", label: "For the page's head", text: '<meta name="viewport" content="width=device-width, initial-scale=1">', source: "the HTML standard's viewport line" }]) : good("Every page read is set up for phones."));
  const broken = pages.filter((p) => { const want = new Set(wordsOf(between(p.html, "title").split(/\s[|–—-]\s/)[0])); if (!want.size) return false; const seen = new Set(wordsOf(`${between(p.html, "h1")} ${textOf(p.html).split(" ").slice(0, 250).join(" ")}`)); return [...want].filter((w) => seen.has(w)).length * 2 < want.size; });
  out.push(broken.length ? fix(`${broken.length} of ${pages.length} pages open with other words than their title promises: ${some(broken.map((p) => pathOf(p.url)))}.`, "Start the page with what the title says. People who do not see it at once go back to the results.") : good("Every page read opens with what its title promises."));
  out.push(tech?.on ? note(`Google's speed test, last run ${tech.on}: technical score ${tech.score ?? "–"} of 100 (Technical SEO).`) : note("Google's own speed test was not run yet: open Technical SEO and press Test my pages."));
  return out;
}

/** VSEO · the videos on the site, and the channel it links to */
export function vseoLines(pages, { channel = null, tube = null } = {}) {
  const found = pages.map((p) => ({ p, v: videosOf(p) })), out = found.flatMap(({ p, v }) => videoLines(p, v)), links = [...new Set(pages.flatMap((p) => linksIn(p.html, p.url)).filter((l) => /^https?:\/\/(?:www\.)?youtube\.com\/(?:@|channel\/|c\/|user\/)/i.test(l)))];
  if (!found.some(({ v }) => v.videos.length || v.ld.length)) out.push(note("No video on the pages read."));
  out.push(links.length ? good(`Your site links to your YouTube channel (${links[0]}).`) : channel ? fix("Your site does not link to your YouTube channel.", "Link the channel in your page footer, and name it in your Organization markup (sameAs).") : note("No YouTube channel is linked or saved. If you make videos, connect the channel in YouTube advice."));
  if (tube) out.push(note(`YouTube, last run: ${tube}`));
  return out;
}

const NETWORK = /^https?:\/\/(?:[a-z-]+\.)?(facebook|instagram|linkedin|tiktok|pinterest|x|twitter|threads|youtube)\.(?:com|net)\/(?!sharer|share|intent|dialog|plugins|pin\/create|embed)./i;
/** SOCIAL · the share cards, and the profiles the site names */
export function socialLines(pages, { profile = null } = {}) {
  const need = ["og:title", "og:description", "og:image"], bad = pages.map((p) => ({ p, miss: need.filter((k) => !metaOf(p.html, k)) })).filter((x) => x.miss.length), out = [];
  out.push(bad.length ? fix(`${bad.length} of ${pages.length} pages have no full share card: ${some(bad.map((b) => `${pathOf(b.p.url)} (no ${b.miss.join(", ")})`))}.`, "Add the title, text and picture a network shows when somebody shares the page.", bad.slice(0, 3).map(({ p }) => ({ kind: "code", label: `For ${pathOf(p.url)}`, text: [["og:title", between(p.html, "title")], ["og:description", metaOf(p.html, "description")]].filter(([, v]) => v).map(([k, v]) => `<meta property="${k}" content="${v.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">`).join("\n"), source: "the page's own title and description; add og:image with your own picture" })).filter((r) => r.text)) : good(`All ${pages.length} pages read have a share card: title, text and picture.`));
  const said = pages.flatMap((p) => [...linksIn(p.html, p.url), ...ldNodes(p.html).flatMap((n) => [].concat(n.sameAs ?? []).map(String))]), nets = new Map(); for (const l of said) { const m = NETWORK.exec(l); if (m && !nets.has(m[1].toLowerCase())) nets.set(m[1].toLowerCase(), l); }
  out.push(nets.size ? good(`Your site names your profiles on: ${[...nets.keys()].join(", ")}.`) : fix("Your site names none of your social profiles.", "Link your real profiles in the footer and in your Organization markup (sameAs), so networks and search engines know which ones are yours."));
  out.push(profile ? note(`Captions and profile text, last checked: ${profile}`) : note("Whether your captions and profile text say the words people search is checked in Social networks (paste them there; no network page is read)."));
  return out;
}

const PLACE = /^(?:LocalBusiness|Store|Restaurant|CafeOrCoffeeShop|Bakery|Hotel|LodgingBusiness|Dentist|Physician|MedicalClinic|Hospital|Pharmacy|LegalService|Attorney|RealEstateAgent|BeautySalon|HairSalon|HealthClub|AutoRepair|ProfessionalService|FoodEstablishment|School|Museum|Library|TravelAgency)$/;
/** LOCAL · is this a place, and does the site say where it is */
export function localLines(pages, { nap = null, profile = null } = {}) {
  const node = pages.flatMap((p) => ldNodes(p.html)).find((n) => typed(n, PLACE)), tel = pages.some((p) => /href=["']tel:/i.test(p.html)), street = pages.some((p) => /<address\b/i.test(p.html)) || ldHas(pages, "streetAddress"), out = [];
  if (!node && !tel && !street && !profile) return [note("Your site shows no street address and no phone number. If customers visit you or you serve an area, fill in your business in Local SEO.")];
  if (node) { const miss = [["name", node.name], ["address", node.address], ["telephone", node.telephone]].filter(([, v]) => !v || !String(typeof v === "object" ? JSON.stringify(v) : v).trim()).map(([k]) => k); out.push(miss.length ? fix(`Your business markup lacks ${miss.join(", ")}.`, "Local SEO makes the full markup from the facts you type once.") : good("Your business markup holds name, address and phone.")); }
  else out.push(fix("Your site shows contact details, but no business markup (LocalBusiness).", "Fill in your business in Local SEO and copy the markup it makes."));
  out.push(nap ? { ...(nap.score === 100 ? good(`Name, address and phone were 100% the same everywhere on ${nap.on}.`) : fix(`Name, address and phone were ${nap.score ?? "–"}% the same on ${nap.on}.`, "Open Local SEO: each difference is listed with its fix.")) } : note("Whether your name, address and phone are the same on Google and in directories is checked in Local SEO."));
  return out;
}
const ldHas = (pages, key) => pages.some((p) => ldNodes(p.html).some((n) => JSON.stringify(n).includes(`"${key}"`)));

/** the store links on the pages, each app once */
export const storeLinksOf = (pages) => { const by = new Map(); for (const l of pages.flatMap((p) => linksIn(p.html, p.url)).filter((l) => /^https?:\/\/(?:apps\.apple\.com|itunes\.apple\.com|play\.google\.com|apps\.microsoft\.com)\//i.test(l))) { const s = parseStoreLink(l); if (!s.why && !by.has(`${s.store}:${s.id}`)) by.set(`${s.store}:${s.id}`, { ...s, link: l }); } return [...by.values()]; };

export function everywhereJob({ d, load, keep, today, now, fetchImpl, pace, summaries }) {
  const open = async (url, rb, accept = "text/html") => { const a = await rb.check(url).catch(() => null); if (!a?.allowed) return { why: "its robots.txt asks not to be read" }; const at = now(); try { const r = await fetchImpl(url, { headers: { "user-agent": USER_AGENT, accept }, signal: AbortSignal.timeout(30000) }), ms = Math.round(now() - at); if (!r.ok) return { why: `answered ${r.status}` }; return { url: r.url || url, ms, html: (await r.text()).slice(0, 1_500_000) }; } catch { return { why: "could not be opened" }; } };
  async function listing(s, rb) {
    if (s.store === "play") return [note(`Google Play: ${s.id} is linked. Reading its listing uses your search-data account (about a cent): open App stores (ASO).`)];
    let L = null, why = null;
    if (s.store === "apple") { const r = await fetchImpl(lookupUrl(s.id, s.country), { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(30000) }).then((x) => (x.ok ? x.json() : null)).catch(() => null); L = appleListingOf(r, { country: s.country }); if (!L) why = "Apple's Lookup service did not find it"; }
    else { const p = await open(msPageUrl(s.id), rb); L = p.html ? msListingOf(p.html, { id: s.id }) : null; if (!L) why = p.why ?? "the page holds no listing text"; }
    if (!L) return [unread(`${STORES[s.store].name}: ${s.id} could not be read (${why}). Press again later.`)];
    const r = listingScore(L, { today: today() }); return [note(s.store === "ms" ? `${STORES.ms.name}: ${L.title}. Only its title and description stand on the store's public page, so only those were checked; paste your keywords in App stores (ASO).` : `${STORES[s.store].name}: ${L.title}, listing score ${r.score} of 100, read from ${L.from.name}.`), ...r.lines.filter((l) => l.ok !== null)];
  }
  async function check(id) {
    const p = d.productOf(id), site = d.pread(id, "site-read.json", null); let home; try { home = new URL(/^https?:/i.test(p.site) ? p.site : `https://${p.site}`).href; } catch { return { refused: "Save your website's address first (Settings)." }; }
    const rb = createRobotsCache({ fetchImpl, userAgent: USER_AGENT }), want = [home, ...(site?.pages ?? []).filter((x) => x.url && !x.noindex && x.url.replace(/\/$/, "") !== home.replace(/\/$/, "") && pathOf(x.url) !== "/").map((x) => x.url)], pages = [], notRead = [];
    /* without an earlier check, the home page's own links give the other pages */
    for (let i = 0; i < want.length && pages.length < PAGES && i < PAGES * 3; i++) { if (i) await pace(d.pageMs ?? 700); const r = await open(want[i], rb); if (!r.html) { notRead.push(`${want[i]} ${r.why}`); if (!i) break; continue; } pages.push(r); if (i === 0 && want.length === 1) { const host = new URL(r.url).host; want.push(...new Set(linksIn(r.html, r.url).map((l) => l.replace(/[#?].*$/, "")).filter((l) => new URL(l).host === host && pathOf(l) !== "/" && !/\.[a-z0-9]{2,5}$/i.test(pathOf(l))))); } }
    if (!pages.length) return { refused: `Your home page could not be read: ${notRead[0]}.` };
    const F = await import("./features.mjs"), card = d.pread(id, "check.json", null)?.card ?? d.pread(id, "check.json", null) ?? {}, last = (await summaries(id)) ?? {}, L = {}, first = unread("Your whole site was not checked yet: press Check my site now, then this again.");
    L.seo = site?.pages?.length ? F.seoCheck(site, { fixFirst: [], ...card }).lines : [first];
    L.aeo = site?.pages?.length ? F.aeoCheck(site).lines : [first];
    L.geo = [...(site?.pages?.length ? F.geoCheck(site).lines : [first]), last.aiv ? note(`The assistants themselves, last asked: ${last.aiv}`) : note("Whether the assistants really name you is asked in AI search visibility; that uses your own keys, so it is never run from here.")];
    L.llmo = llmoLines(pages, { brand: p.name }); L.sxo = sxoLines(pages, { tech: load(id, "tech") });
    const stores = storeLinksOf(pages); L.aso = []; for (const s of stores.slice(0, STORE_LINKS)) L.aso.push(...await listing(s, rb)); if (!stores.length) L.aso.push(note("No app store link on the pages read. If you have an app, paste its store link in App stores (ASO)."));
    L.vseo = vseoLines(pages, { channel: d.channelOf?.(id) ?? null, tube: last.tube }); L.social = socialLines(pages, { profile: last.social });
    const lo = load(id, "local"); L.local = localLines(pages, { nap: lo.nap ?? null, profile: lo.profile ?? null });
    const slim = (l) => ({ ok: l.ok ?? null, line: clean(l.line), ...(l.unread ? { unread: true } : {}), ...(l.ok === false ? { problem: clean(l.problem ?? l.line), solution: clean(l.solution), ready: l.ready ?? [] } : {}) });
    const kinds = NINE.map((k) => { const lines = L[k.id].map(slim), measured = lines.filter((l) => l.ok !== null).length, bad = lines.filter((l) => l.ok === false).length; return { id: k.id, lines, measured, bad, score: linesScore(lines) }; });
    const was = load(id, "everywhere").last ?? null, x = { last: { on: today(), pages: pages.map((q) => ({ url: q.url, ms: q.ms })), notRead, kinds }, before: was ? { on: was.on, kinds: was.kinds.map(({ id: i, bad, measured }) => ({ id: i, bad, measured })) } : null }; keep(id, "everywhere", x);
    return { ok: true, line: said(x.last) };
  }
  const said = (l) => { const m = l.kinds.filter((k) => k.measured), b = l.kinds.reduce((t, k) => t + k.bad, 0); return `${m.length} of 9 kinds measured on ${l.pages.length} ${l.pages.length === 1 ? "page" : "pages"}; ${b} ${b === 1 ? "thing" : "things"} to fix (${l.on}).`; };
  function view(id) {
    const x = load(id, "everywhere"), l = x.last, sections = [];
    if (l) {
      const was = new Map((x.before?.kinds ?? []).map((k) => [k.id, k]));
      sections.push({ title: "The nine places people search", read: `Measured ${l.on} on ${l.pages.length} of your own pages${l.notRead?.length ? ` (not read: ${l.notRead.join("; ")})` : ""}. A count is the number of checks that failed; it is not a position and promises none.`, table: { cols: ["Kind", "What it means", "Checked now", "To fix", "Before", "Where to work on it"], rows: NINE.map((n) => { const k = l.kinds.find((y) => y.id === n.id), w = was.get(n.id); return [`${n.short}: ${n.name}`, n.means, k.measured ? `${k.measured} ${k.measured === 1 ? "check" : "checks"}` : k.lines.some((y) => y.unread) ? "not read yet" : "nothing to measure here", k.measured ? k.bad : "–", w?.measured ? w.bad : "–", n.where]; }) } });
      for (const n of NINE) sections.push({ title: `${n.short}: ${n.means}`, read: `Work on it in: ${n.where}.`, lines: l.kinds.find((y) => y.id === n.id).lines });
    }
    return { job: "everywhere", ...EVERYWHERE_JOB, money: "Free. Nothing is bought here.", sections, fields: [], buttons: [{ press: "check", label: "Check all nine", cost: "Free" }] };
  }
  return { view, press: { check }, summary: (id) => { const l = load(id, "everywhere").last; return l && said(l); } };
}
