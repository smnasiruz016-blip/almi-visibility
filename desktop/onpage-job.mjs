/**
 * RR-492 · "ONE PAGE, ONE SEARCH" — the screen for WEB-12 (score a page for a search, again after you change it), CNT-01 (a brief from the pages
 * that rank, each item with the pages it came from) and CNT-02 (score a draft, see what it leaves out). Reading pages is free and obeys
 * robots.txt. The live top 10 is bought only through the client's own search-data account, inside its caps; without it the client pastes the
 * addresses. Nothing is published or changed on any site.
 */
import { briefOf, pageScore } from "./page-score.mjs";
import { serpTask, countryName } from "./rank-track.mjs";
import { createRobotsCache } from "../src/crawl/robots.mjs";
import { USER_AGENT } from "./user-agent.mjs";

export const ONPAGE_JOB = Object.freeze({ title: "One page, one search", does: "Scores one page, or a draft you paste, for the search you choose, and makes a writing brief from the pages that rank for it.", youGet: "A score with each fix, the subjects your text leaves out, and a brief with headings and questions, each with the pages it came from.", time: "Under a minute. Free when you paste the addresses; finding the top 10 for you uses your search-data account (under a cent)." });
/** Google's own addresses (google.com/goto?…): Visibility never opens one */
const GOOGLE_OWN = /^https?:\/\/(?:www\.)?google\.[a-z.]+\//i;
export function onpageJob({ load, keep, buyer, moneyLine, today, now, pace, fetchImpl, clean, hostOf, d }) {
  const robots = () => createRobotsCache({ fetchImpl, userAgent: USER_AGENT });
  const open = async (url, rb = robots()) => { try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) return { why: "is not a web address" }; const a = await rb.check(u.href); if (!a.allowed) return { why: a.state === "UNKNOWN" ? "its robots.txt could not be read" : "its robots.txt asks not to be read" }; const r = await fetchImpl(u.href, { headers: { "user-agent": USER_AGENT, accept: "text/html" }, signal: AbortSignal.timeout(30000) }); if (!r.ok) return { why: `answered ${r.status}` }; return { html: (await r.text()).slice(0, 1_500_000), url: r.url || u.href }; } catch { return { why: "could not be opened" }; } };
  const word = (x, input) => clean(input.keyword) || x.keyword || "";
  async function brief(id, input) {
    const x = load(id, "onpage"), keyword = word(x, input); if (!keyword) return { refused: "Give the search first, for example: ielts writing task 2 tips." };
    const country = String(input.country || x.country || "us").toLowerCase(); let urls = String(input.addresses ?? "").split(/\s+/).map((u) => u.trim()).filter((u) => /^https?:\/\//i.test(u)).slice(0, 10), source = "the addresses you pasted", features = null;
    if (!urls.length) {
      if (!countryName(country)) return { refused: `"${country}" is not a country code Visibility knows (for example: us, gb, pk).` };
      const r = await buyer("onpage").live("/serp/google/organic/live/advanced", { ...serpTask(keyword, country), priority: undefined, depth: 10 }, { worst: 0.01, what: `the first page for "${keyword.slice(0, 60)}"` });
      if (!r.ok) return { refused: `${r.why} Or search for it yourself, and paste the addresses of the first pages in the box.` };
      const items = (r.result ?? []).flatMap((y) => y?.items ?? []); urls = items.filter((i) => i?.type === "organic" && i.url).slice(0, 10).map((i) => i.url); source = `the first page of Google for ${countryName(country)}, through DataForSEO`;
      features = { ai_overview: items.some((i) => i.type === "ai_overview"), people_also_ask: items.some((i) => i.type === "people_also_ask"), video: items.some((i) => i.type === "video") };
    }
    const own = hostOf(d.productOf(id)?.site), pages = [], notRead = [], rb = robots(), hid = urls.filter((u) => GOOGLE_OWN.test(u)); urls = urls.filter((u) => !GOOGLE_OWN.test(u)); if (hid.length) notRead.push({ url: `${hid.length} ${hid.length === 1 ? "page" : "pages"}`, why: "whose address Google hid" });
    for (const u of [...new Set(urls)]) { if (own && hostOf(u) === own) { notRead.push({ url: u, why: "is your own page" }); continue; } const p = await open(u, rb); if (p.html) pages.push(p); else notRead.push({ url: u, why: p.why }); await pace(d.pageMs ?? 1000); }
    if (pages.length < 2) return { refused: `A brief needs at least two pages that can be read. ${notRead.map((n) => `${n.url} ${n.why}`).join("; ")}` };
    const b = briefOf({ keyword, pages }); keep(id, "onpage", { ...x, keyword, country, brief: { ...b, on: today(now), source, features, notRead } });
    return { ok: true, line: `The brief is ready: ${b.topics.length} subjects and ${b.questions.length} questions from ${b.read.length} pages.${notRead.length ? ` Not read: ${notRead.length}.` : ""}` };
  }
  const topicsFor = (x, keyword) => (x.brief && x.brief.keyword.toLowerCase() === keyword.toLowerCase() ? x.brief.topics : []);
  const kept = (x, r, what) => { const was = [...(x.scores ?? [])].reverse().find((s) => s.what === what && s.keyword === r.keyword); x.scores = [...(x.scores ?? []), { what, keyword: r.keyword, on: new Date(now()).toISOString(), score: r.score }].slice(-200); return was?.score ?? null; };
  const said = (r, was) => `${r.score} of 100${was === null ? "" : was === r.score ? " (the same as before)" : ` (it was ${was})`}.`;
  async function check(id, input) {
    const x = load(id, "onpage"), keyword = word(x, input), page = clean(input.page); if (!keyword || !page) return { refused: "Give the search and the address of one page." };
    const p = await open(/^https?:\/\//i.test(page) ? page : `https://${page}`); if (!p.html) return { refused: `${page} ${p.why}.` };
    const r = pageScore({ keyword, url: p.url, html: p.html, topics: topicsFor(x, keyword) }), was = kept(x, r, p.url); keep(id, "onpage", { ...x, keyword, last: { ...r, on: today(now), page: p.url, was } });
    return { ok: true, line: said(r, was) };
  }
  async function draft(id, input) {
    const x = load(id, "onpage"), keyword = word(x, input), text = String(input.draft ?? "").slice(0, 200_000); if (!keyword || clean(text).length < 40) return { refused: "Give the search and paste your draft." };
    const r = pageScore({ keyword, draft: text, isDraft: true, topics: topicsFor(x, keyword) }), was = kept(x, r, "draft"); keep(id, "onpage", { ...x, keyword, draft: text, last: { ...r, on: today(now), page: null, was } });
    return { ok: true, line: said(r, was) };
  }
  function view(id) {
    const x = load(id, "onpage"), sections = [], l = x.last, b = x.brief, at = (ps) => ps.map((u) => hostOf(u)).join(", ");
    if (l) sections.push({ title: `${l.page ? "Your page" : "Your draft"}: ${l.score} of 100 for "${l.keyword}"`, read: `${l.page ? `${l.page}, read` : "Checked"} ${l.on}.${l.was === null ? "" : ` Before: ${l.was}.`} This is AlmiVisibility's own score: the share of the checks below that pass. It is not Google's, and it does not promise a position.${l.subjects ? "" : " Make a brief first to also see which subjects are left out."}`, lines: [...l.checks].sort((p, q) => p.ok - q.ok || q.weight - p.weight).map((c) => (c.ok ? { ok: true, line: c.line } : { ok: false, line: c.line, problem: c.line, solution: c.fix, ready: [] })) });
    if (l?.missing?.length) sections.push({ title: `Left out (${l.missing.length})`, read: "Subjects several of the leading pages cover and your text does not. Add only what is true and useful for your reader.", table: { cols: ["Subject", "Pages that cover it"], rows: l.missing.map((t) => [t, at((b?.topics ?? []).find((y) => y.topic === t)?.pages ?? [])]) } });
    if (b) {
      sections.push({ title: `Writing brief for "${b.keyword}"`, read: `Made ${b.on} from ${b.source}.${b.features ? ` Google's page also showed: ${[b.features.ai_overview && "an AI Overview", b.features.people_also_ask && "People also ask", b.features.video && "videos"].filter(Boolean).join(", ") || "no extra boxes"}.` : ""} Use it to see what readers expect; write your own words and facts.`, table: { cols: ["Page read", "Title", "Words", "Subheadings"], rows: b.read.map((p) => [p.url, p.title, p.words, p.headings]) }, lines: (b.notRead ?? []).map((n) => ({ ok: null, line: `Not read: ${n.url} ${n.why}.` })) });
      for (const [title, rows, col] of [["Subjects they share", b.topics.map((t) => [t.topic, t.pages.length, at(t.pages)]), "Subject"], ["Headings they use", b.headings.map((h) => [h.heading, h.pages.length, at(h.pages)]), "Heading"], ["Questions they answer", b.questions.map((h) => [h.heading, h.pages.length, at(h.pages)]), "Question"]]) if (rows.length) sections.push({ title, read: `Counted on ${b.on} in the ${b.read.length} pages listed above (${b.source}).` /* RR-493 REP-03 */, table: { cols: [col, "Pages", "Where"], rows } });
    }
    return { job: "onpage", ...ONPAGE_JOB, money: moneyLine("onpage"), score: l?.score ?? null, sections,
      fields: [{ name: "keyword", label: "The search you want this page to be found for", value: x.keyword ?? "", placeholder: "ielts writing task 2 tips" }, { name: "page", label: "Your page's address (to score a page)", value: l?.page ?? "" }, { name: "draft", label: "Or paste your draft (to score a text)", value: x.draft ?? "", kind: "area" }, { name: "addresses", label: "For the brief: addresses of pages that rank, one per line (2 to 10)", value: "", kind: "area" }, { name: "country", label: "Country for the brief (2 letters)", value: x.country ?? "us" }],
      buttons: [{ press: "check", label: "Score my page", cost: "Free" }, { press: "draft", label: "Score my draft", cost: "Free" }, { press: "brief", label: "Make a writing brief", cost: "Free with pasted addresses; under a cent from your search-data account without" }] };
  }
  return { view, press: { check, draft, brief }, summary: (id) => { const l = load(id, "onpage").last; return l && `"${l.keyword}" ${l.score} of 100 (${l.on}).`; } };
}
