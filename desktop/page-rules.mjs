/**
 * RR-493 · THE RULES EVERY PAGE THIS APP WRITES MUST PASS (Section C of the capability list, 16 rules) — the ones that can be counted on a finished
 * page are counted here, in one place, for every generator. Each fault says the rule's number, so a screen and a test can name it.
 *   Rules kept elsewhere: 1 draft first (publish settings) · 4 inside the site's subject (plan) · 5 no word targets (briefs) · 7 honest dates (publish)
 *   · 12 labels on AI pictures and product text · 13 language links (language-pages) · 15 and 16 advice and index watch (reports).
 */
import { overlap } from "./recipe.mjs";
import { countriesIn } from "./world.mjs";

const clean = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
export const PAGE_RULES = Object.freeze({ copy: 0.3, setCopy: 0.9, ownFacts: 3, density: 0.03, uses: 6, places: 8 });
export const plain = (html) => clean(String(html ?? "").replace(/<(script|style|noscript|head)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&apos;/g, "'"));
const numbers = (t) => (String(t).match(/\d[\d.,]*\d|\d/g) ?? []).map((n) => n.replace(/[.,](?=\d{3}\b)/g, "").replace(",", "."));
export const PROMISE = /\b(?:guarantee(?:d|s)?\b[^.]{0,60}\b(?:rank|first|top|#\s?1|google|chatgpt|ai|citation|cited|traffic|pass|band|score)|(?:rank|be) (?:#\s?1|number one|first) (?:on|in) (?:google|chatgpt|ai)|will (?:be cited|rank first|get you cited)|llms\.txt (?:helps|improves|boosts)[^.]{0,30}google)/i;
/** strings a page's own markup states about things a reader must be able to see */
export function markupStrings(html) { const out = []; for (const m of String(html).matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { let j; try { j = JSON.parse(m[1]); } catch { out.push({ bad: true }); continue; } const walk = (o) => { if (!o || typeof o !== "object") return; if (Array.isArray(o)) return o.forEach(walk); for (const [k, v] of Object.entries(o)) { if (typeof v === "string" && ((/^(?:name|text|price)$/.test(k) && /Question|Answer|Product|Offer/.test(String(o["@type"]))) || k === "headline")) out.push({ key: k, value: v }); else walk(v); } }; walk(j); } return out; }
/**
 * page: { title, html, keyword?, author? } · facts: the text its numbers may come from (null = this generator checks its own numbers) ·
 * others: [{ title, text, url, same? }] the site's own pages and the other drafts · opens: Set of addresses known to open (null = not checked here)
 */
export function pageFaults({ title = "", html = "", keyword = null, author = undefined }, { facts = null, others = [], site = null, opens = null } = {}) {
  const f = [], text = plain(html), say = (rule, why) => f.push({ rule, why });
  if (facts !== null) { const have = new Set(numbers(facts)), odd = [...new Set(numbers(text))].filter((n) => !have.has(n)); if (odd.length) say(2, `it states ${odd.slice(0, 4).join(", ")}, which no source given holds`); }
  for (const o of others) { const s = overlap(text, o.text); if (s > PAGE_RULES.copy) { say(8, `${Math.round(s * 100)}% of its text is also on "${clean(o.title) || o.url}"`); break; } }
  if (author !== undefined && !clean(author)) say(6, "it has no author: choose the real person who answers for it");
  if (site) { const host = (() => { try { return new URL(site).host.replace(/^www\./, ""); } catch { return null; } })(); for (const m of String(html).matchAll(/<a\b([^>]*)>/gi)) { const href = /href\s*=\s*["']([^"']+)/i.exec(m[1])?.[1]; if (!href || /^(?:#|mailto:|tel:)/.test(href)) continue; let u; try { u = new URL(href, site); } catch { say(9, `a link is not an address: ${href.slice(0, 80)}`); continue; } if (opens && u.host.replace(/^www\./, "") === host && !opens.has(u.href.replace(/[#?].*$/, "").replace(/\/$/, ""))) say(9, `it links to a page of yours that does not open: ${u.href}`); if (/\bdata-paid\b/.test(m[1]) && !/rel\s*=\s*["'][^"']*\bsponsored\b/i.test(m[1])) say(9, `a paid link is not marked sponsored: ${u.href}`); } }
  if (keyword) { const k = clean(keyword).toLowerCase(), n = text.toLowerCase().split(k).length - 1, all = text.split(" ").length, part = (n * k.split(" ").length) / Math.max(1, all); if (n >= PAGE_RULES.uses && part > PAGE_RULES.density) say(10, `"${k}" is ${Math.round(part * 100)}% of the text (${n} times): write it as a person would`); }
  for (const s of text.split(/(?<=[.!?])\s+/)) { const p = countriesIn(s); if (p.length >= PAGE_RULES.places || (s.match(/(?:\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)?, ){8,}/u) && s.length < 900)) { say(10, `one sentence is a list of places: "${s.slice(0, 80)}…"`); break; } }
  /* the words only: sentence by sentence: an answer of two facts stands on the page with each fact's source line between them */
  const only = (t) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `, seen = only(text); for (const m of markupStrings(html)) if (m.bad) say(11, "its markup is not valid JSON"); else { const hidden = plain(m.value).split(/(?<=[.!?])\s+/).find((s) => only(s).trim() && !seen.includes(only(s))); if (hidden) { say(11, `its markup says "${hidden.slice(0, 60)}", which a reader cannot see`); break; } }
  if (PROMISE.test(`${title} ${text}`)) say(14, "it promises a place on Google or in an AI answer");
  return f;
}
/** rule 3 · a set of pages made from one template (fields: the row's values its text uses, its name left out): each needs at least 3 facts that most of
 *  the other pages do not share, and no two may read almost the same → Map(index → why) */
export function setFaults(pages) {
  const out = new Map(); if (pages.length < 2) return out; const R3 = PAGE_RULES, val = (v) => clean(v).toLowerCase(), count = new Map(); for (const p of pages) for (const v of new Set((p.fields ?? []).map(val).filter(Boolean))) count.set(v, (count.get(v) ?? 0) + 1);
  pages.forEach((p, i) => { const own = [...new Set((p.fields ?? []).map(val).filter(Boolean))].filter((v) => count.get(v) <= Math.max(1, pages.length / 2)).length; if (own < R3.ownFacts) out.set(i, `it has ${own} facts of its own besides its name; a page needs at least ${R3.ownFacts}`); });
  const w = pages.map((p) => new Set(plain(p.html).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)));
  for (let i = 0; i < pages.length; i++) for (let j = 0; j < i && !out.has(i); j++) { if (out.has(j)) continue; let n = 0; for (const x of w[i]) if (w[j].has(x)) n++; const same = n / Math.max(w[i].size, w[j].size, 1); if (same > R3.setCopy) out.set(i, `${Math.round(same * 100)}% of its words are also on "${pages[j].title}": write more that is true only here`); }
  return out;
}
