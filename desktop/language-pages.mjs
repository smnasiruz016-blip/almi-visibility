/**
 * RR-493 · PAGES IN ANOTHER LANGUAGE (PSEO-03, PSEO-04).
 *   · NATIVE WORDS: such a page is written for a search people really type in that language, read from that country's own search data (DataForSEO
 *     Labs) or from the questions collected in that language. Never an English word translated. No such word known: the page is not made, and it is said.
 *   · LANGUAGE LINKS: every version of a page names every other version, itself and the default (x-default = English). A version whose English
 *     page is not there, or that is not translated yet, names nobody: a link that goes one way is ignored by Google.
 */
import { alternatesFor } from "../src/page/languages.mjs";

/** the country whose search data is read for a language */
export const COUNTRY_OF_LANGUAGE = Object.freeze({ es: "es", de: "de", it: "it", fr: "fr", pt: "br", ar: "sa", ur: "pk", hi: "in", zh: "tw" });
const wordsOf = (t) => String(t ?? "").toLowerCase().normalize("NFC").split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
const bare = (t) => wordsOf(t).map((w) => w.normalize("NFD").replace(/\p{M}/gu, "")).join(" ");
/** [{ text, monthly, from }] best first, one wording once: the data's words that hold the subject, then the questions people asked in it */
export function nativeWords({ rows = [], questions = [], subject = "", country = null, max = 40 }) {
  const want = wordsOf(subject), seen = new Set(), once = (x) => { const k = bare(x.text); return k && !seen.has(k) && seen.add(k); };
  const db = rows.filter((r) => r?.text && (r.monthly ?? 0) > 0 && want.every((w) => wordsOf(r.text).includes(w))).sort((a, b) => b.monthly - a.monthly).map((r) => ({ text: r.text, monthly: r.monthly, on: r.on ?? null, from: `search data${country ? ` (${country.toUpperCase()})` : ""}, an estimate` }));
  return [...db, ...questions.map((q) => ({ text: q, monthly: null, on: null, from: "a question people asked" }))].filter(once).slice(0, max);
}
/** the title holds every word of the search it is written for (accents and order are free) */
export const titleHolds = (title, word) => { const t = bare(title).split(" "), all = bare(title).replace(/ /g, ""); return bare(word).split(" ").filter(Boolean).every((w) => t.includes(w) || (/[^\u0000-\u024f]/.test(w) && all.includes(w))); };
/** one address per language, plain letters in every language: the English page's own name and the language's code */
export const languagePath = (baseSlug, lang) => `/${baseSlug}-${lang}`;
/** drafts [{ url, title, html }] and langOf(url) → { lang, base (the English title), untranslated } | null → how many pages now name each other */
export function linkLanguages(drafts, langOf) {
  const by = new Map(); for (const d of drafts) { const m = langOf(d.url); if (m?.lang && m.lang !== "en" && !m.untranslated) by.set(m.base, [...(by.get(m.base) ?? []), { d, lang: m.lang }]); }
  let n = 0; for (const [base, versions] of by) {
    const en = drafts.find((d) => d.title === base && !langOf(d.url)?.lang); if (!en) continue;
    const urls = { en: en.url, ...Object.fromEntries(versions.map((v) => [v.lang, v.d.url])) }, tags = alternatesFor(Object.keys(urls), (l) => urls[l]);
    for (const d of [en, ...versions.map((v) => v.d)]) { d.html = d.html.replace(/<link rel="alternate" hreflang="[^"]*" href="[^"]*">/g, "").replace("</head>", `${tags}</head>`); n++; }
  }
  return n;
}
