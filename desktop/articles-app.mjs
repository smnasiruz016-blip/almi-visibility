/**
 * RR-474 items 1, 8, 9, 10 · THE ARTICLES OF A PRODUCT, inside the app: which question is next, the writing as one job on the job board, the
 * finished articles kept in their own file (never among the SEO pages), where they are published, and their posts.
 *   · An article goes to the product's own site, or to another WordPress site chosen for articles only (AlmiWorld's own: almiworld.com/blog-2).
 *   · The client's choice stands: "after I approve it", or "automatically once every check passes". A low hook score is never published by itself.
 *   · Right before it goes, the article is checked again from its own words and facts.
 * Everything the app does (files, keys, the board, the publisher) is handed in by desktop/main.mjs.
 */
import { articleFaults, articlePosts, formatOf, renderArticle, slugOfTitle, toneOf, unitsOf, citesIn, FORMATS, TONES } from "./blog-post.mjs";
import { writeArticle, heldFacts, ARTICLE } from "./blog-writer.mjs";
import { factReport } from "./page-evidence.mjs"; // RR-492 CNT-06
import { CLAIMS_FILE, claimsOfProduct, usableClaims, claimFrom } from "./product-claims.mjs";
import { officialHostsOf } from "./answer-finder.mjs";
import { PRICES } from "./ai-coach.mjs";
import { coverPicture, linkable, nearest, openNow, placeLinks, timeHasCome } from "./article-extras.mjs"; // RR-493
import { pageFaults as ruleFaults, plain } from "./page-rules.mjs"; // RR-493: the generator rules

export const BLOG_FILE = "blog-articles.json", LAST_FILE = "article-last.json", BLOG_SITE_FILE = "articles-site.json";
const clean = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
const tokens = (s) => new Set((String(s).toLowerCase().match(/[a-z0-9+]{2,}/g) ?? []).filter((w) => !/^(the|a|an|of|and|or|to|in|on|for|is|are|do|does|what|how|which|can|i|my|you|your|with|it)$/.test(w)));
const alike = (a, b) => { const x = tokens(a), y = tokens(b), n = [...x].filter((w) => y.has(w)).length; return n / Math.max(1, Math.min(x.size, y.size)); };
const ASKS = /^(how|what|why|which|where|when|who|is|are|can|does|do|should|will)\b|\bvs\b|\bor\b/i;

/** the recorded questions of a product, each once: [{ question, on? }] */
export function recordedQuestions({ pages = null, autoPlan = null, asked = [] }) {
  const out = [], seen = new Set(), add = (q) => { const t = clean(q?.question ?? q?.text ?? q), k = t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); if (!t || t.length > 140 || !ASKS.test(t) || seen.has(k)) return; seen.add(k); out.push({ question: t }); };
  for (const p of pages?.plan ?? []) { add(p.question); for (const q of p.alsoAsked ?? []) add(q); }
  for (const p of autoPlan?.pages ?? []) { for (const q of p.questions ?? []) add(q); for (const it of p.items ?? []) add(it.question); }
  asked.forEach(add); return out;
}
/** the sourced lines the product already holds: [{ question, text, link, source, readOn, official }] */
export const heldRows = (pages) => (pages?.plan ?? []).flatMap((p) => (p.answers ?? []).map((c) => ({ question: p.question, text: c.text, quote: c.quote ?? null, link: c.link, source: c.source, readOn: c.readOn, official: c.official === true, own: c.ownProduct === true, view: c.view === true }))).filter((c) => !c.own && !c.view && /^https?:\/\//.test(c.link ?? ""));
/** the next question to write about: never one already written; a comparison, a mistake or a verdict makes the stronger article, so it comes first */
export function nextQuestion(questions, articles = []) {
  const left = questions.filter((q) => !articles.some((a) => alike(a.question, q.question) >= 0.8)), want = { mistakes: 3, vs: 3, myth: 2, verdict: 2, story: 2, howto: 1 };
  return left.map((q, i) => ({ q, s: want[formatOf(q.question)] - i / Math.max(1, left.length) })).sort((a, b) => b.s - a.s)[0]?.q ?? null;
}
export const costLine = (c) => (c ? `$${c.total.toFixed(2)} of your AI (research $${c.research.toFixed(2)}, writing $${c.write.toFixed(2)}, judging $${c.judge.toFixed(2)})` : null);

const mainOf = (h) => `${/<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(h ?? "")?.[1] ?? h ?? ""}${(String(h ?? "").match(/<script[^>]*ld\+json[^>]*>[\s\S]*?<\/script>/gi) ?? []).join("")}`;
export function articlesApp(d) {
  const list = (id) => d.pread(id, BLOG_FILE, []), today = () => new Date().toISOString().slice(0, 10);
  const find = (id, url) => list(id).find((x) => x.url === url) ?? null;
  const site = (id) => d.pread(id, BLOG_SITE_FILE, null); // a WordPress site for articles only
  const target = (id) => site(id) ?? d.conn(id);
  const keyName = (id, t) => (site(id) ? d.keyNameOf(t.kind, `${id}-articles`) : d.keyNameOf(t.kind, id));
  const claims = (id, s) => claimsOfProduct({ saved: d.pread(id, CLAIMS_FILE, null), site: s.product?.site, what: s.setup?.product?.what, name: s.product?.name, today: today() });
  const tone = (s) => toneOf(s.setup?.articlesPerDay?.tone).id;
  const questions = (id) => recordedQuestions({ pages: d.pread(id, "pages.json", null), autoPlan: d.pread(id, "auto-plan.json", null), asked: d.askedOf(id) });

  /** why no article can be written now (null = it can) */
  function blocked(id, s) {
    if (!d.hasWebsite(s)) return "articles are made for a website, and this product has none";
    if (!d.ctaOf(s)) return d.NO_CTA;
    const ai = d.aiOf(s); if (!ai || ai.provider !== "anthropic") return "connect your Claude or ChatGPT key in Settings → Your AI connection: your articles are written with it";
    const ok = d.ledger.allowed(); if (!ok.ok) return ok.why;
    if (d.ledger.left() < ARTICLE.worstUsd) return `less than $${ARTICLE.worstUsd.toFixed(2)} of your monthly AI limit is left, and one article may need that much. Raise it in Settings → Your AI connection, or wait for next month`;
    return null;
  }
  /** write one article now. The question: the client's own words, or the next recorded one. → the job's result */
  async function write(id, { question = null, format = null, by = "the app" } = {}) {
    const key = `article:${id}`; if (d.board.running(key)) return { ok: false, busy: true, why: "An article is being written now." };
    const s = d.read(id), no = blocked(id, s); if (no) return { ok: false, why: no };
    if (format && !FORMATS.includes(format)) return { ok: false, why: "Choose a kind of article from the list." };
    const asked = questions(id), q = clean(question) || nextQuestion(asked, list(id))?.question; if (!q) return { ok: false, why: "no recorded question is left to write about. Type your own topic, or collect more searches" };
    if (q.length > 200) return { ok: false, why: "Write the topic in one short question (at most 200 characters)." };
    d.board.start(key, { product: id, kind: "article", label: "Writing your article", what: q, long: true });
    let out; try {
      const pages = d.pread(id, "pages.json", null), name = s.product?.name ?? id, ai = d.aiOf(s), reader = d.reader(), subject = d.aboutOf(s);
      const near = asked.filter((x) => alike(x.question, q) >= 0.34).sort((a, b) => alike(b.question, q) - alike(a.question, q)), rest = asked.filter((x) => !near.includes(x));
      /* RR-493 (live: an article was paid for and then refused, because only one question was recorded and its FAQ needs three): Google's own "People also ask" for this topic fills the list before anything is written */
      const google = near.length < 4 && d.moreQuestions ? (await d.moreQuestions(id, q).catch(() => [])).map((t) => ({ question: clean(t) })).filter((x) => x.question && !near.some((y) => alike(y.question, x.question) >= 0.8)) : [], mine = [...near, ...google, ...rest].slice(0, 11);
      if (d.moreQuestions && mine.filter((x) => alike(x.question, q) < 0.95).length < 2) { const why = "fewer than 3 real questions are known on this topic, and an article answers at least 3. Run Keyword research on it, or switch on search data, then try again. Nothing was spent on writing"; d.board.finish(key, { ok: false, line: `No article: ${why}.` }); d.pwrite(id, LAST_FILE, { on: new Date().toISOString(), day: today(), by, question: q, ok: false, why, faults: [], costUsd: null, notes: [] }); return { ok: false, why }; }
      out = await writeArticle({ key: ai.key, question: q, format, tone: tone(s), audience: d.audienceOf(s, q), subject, product: { name, what: s.setup?.product?.what ?? "" }, own: s.product?.site, claims: usableClaims({ saved: d.pread(id, CLAIMS_FILE, null), site: s.product?.site, what: s.setup?.product?.what, name, today: today() }),
        asked: mine, held: heldFacts(q, heldRows(pages)), officialHosts: officialHostsOf(d.pread(id, "auto-plan.json", null) ?? { pages: [] }), read: (u) => reader.read(u), today: today(), allowed: () => d.ledger.allowed().ok, onUsage: (u) => d.ledger.add(u), onStep: (what) => d.board.step(key, { what }), ...(d.aiBase ? { base: d.aiBase } : {}) });
      if (out.ok) out.record = await keep(id, s, q, out);
    } catch (e) { out = { ok: false, why: `The article stopped: ${d.scrub(e?.message ?? e)}` }; }
    d.pwrite(id, LAST_FILE, { on: new Date().toISOString(), day: today(), by, question: q, ok: out.ok, why: out.why ?? null, faults: (out.faults ?? []).slice(0, 12), costUsd: out.costUsd ?? null, notes: (out.notes ?? []).slice(0, 12) });
    let line = out.ok ? `Your article is ready: "${out.record.h1}". Hook score ${out.score} of ${ARTICLE.outOf}. It cost ${costLine(out.costUsd)}.` : `No article: ${out.why}${out.costUsd ? ` It cost ${costLine(out.costUsd)}.` : ""}`;
    if (out.ok && d.auto(id, s) && target(id)?.kind && !out.low && !timeHasCome(s.setup?.articlesPerDay?.at)) line += ` It goes out at ${s.setup.articlesPerDay.at}.`;
    else if (out.ok && d.auto(id, s) && target(id)?.kind && !out.low) { const p = await publish(id, out.record.url); line += ` ${p.line ?? p.why}`; }
    if (out.ok) d.didIt(id, line); d.board.finish(key, { ok: out.ok, line }); return { ...out, line };
  }
  const originOf = (id, s) => { const t = target(id), base = t?.kind === "wordpress" || t?.kind === "github" ? t.site : s.product?.site; try { return String(base).replace(/\/+$/, ""); } catch { return ""; } };
  async function keep(id, s, question, out) {
    const look = site(id) ? null : await d.ensureLook(id), a = out.article, t = target(id), taken = new Set(list(id).map((x) => x.url));
    const base = t?.kind === "github" || site(id) ? originOf(id, s) : `${new URL(s.product.site).origin}/blog`; let slug = slugOfTitle(a.title), url = `${base}/${slug}`; for (let n = 2; taken.has(url); n++) url = `${base}/${slug}-${n}`;
    const drawn = d.inSiteLook(renderArticle(a, { facts: out.facts, design: look?.shell || !look ? null : d.designFromSite(look), cta: d.ctaOf(s), url, on: today(), author: s.product?.name ?? id, person: clean(s.setup?.articlesPerDay?.person) || null, made: s.setup?.articlesPerDay?.made === true }), look?.shell ?? null);
    /* RR-493 CNT-05: links to the client's own pages, each opened now; none is made up */
    const origin = (() => { try { return new URL(s.product.site).origin; } catch { return null; } })(), known = origin && d.sitePages ? linkable(d.sitePages(id), { self: url, origin }) : [], open = known.length ? await openNow(nearest(known, drawn.replace(/<[^>]+>/g, " ")), { fetchImpl: d.openPage }) : [], { html, links } = placeLinks(drawn, open);
    const used = new Set(unitsOf(a).flatMap((u) => citesIn(u.text))), { titles, ...article } = a;
    const rec = { kind: "blog", url, title: a.title, h1: a.h1, question, format: a.format, tone: a.tone, day: today(), madeOn: new Date().toISOString(), readyAsDraft: true, html, links, article, titles: (titles ?? []).map((x) => ({ title: x.title, formula: x.formula, faults: x.faults })), facts: out.facts.filter((f) => used.has(f.id)), asked: (a.faq ?? []).map((f) => ({ id: f.askedId })).filter((f) => f.id), posts: articlePosts(a, url), score: out.score, scores: out.scores, scoreBefore: out.scoreBefore, low: out.low === true, costUsd: out.costUsd };
    d.pwrite(id, BLOG_FILE, [...list(id), rec]); d.pwrite(id, "articles.json", [...d.pread(id, "articles.json", []), { url, title: rec.h1, question, day: rec.day, kind: "blog" }]);
    return rec;
  }
  /** publish one article: the client's choice, the connection, and the checks again right before it goes */
  async function publish(id, url) {
    const a = find(id, url), s = d.read(id); if (!a) return { ok: false, why: "No such article." };
    const stop = d.mayPublish(id, s); if (stop) return { ok: false, ...stop };
    const t = target(id); if (!t?.kind) return { ok: false, needsConnection: true, why: "First choose where your articles are published." };
    if (d.pread(id, "published.json", []).some((x) => x.url === url && (x.state === "LIVE" || x.state === "PREVIEW"))) return { ok: false, why: "This article is already published." };
    const faults = articleFaults(a.article, { facts: a.facts, product: s.product?.name ?? "", year: Number(a.day.slice(0, 4)) }); if (faults.length) return { ok: false, why: `Not published — a check failed right before publishing: ${faults.slice(0, 3).map((f) => f.why).join("; ")}` };
    /* RR-493 · the rules for every page this app writes, counted on the finished article: no copy of another article, no list of places, markup that says what is shown, no promise */
    const broken = ruleFaults({ title: a.title, html: mainOf(a.html), keyword: null }, { others: list(id).filter((x) => x.url !== a.url && !x.sameAs).map((x) => ({ title: x.h1, text: plain(mainOf(x.html)) })) }); if (broken.length) return { ok: false, why: `Not published — ${broken.slice(0, 3).map((f) => f.why).join("; ")}.` };
    const picture = t.kind === "wordpress" && d.picture ? await d.picture({ title: a.h1, brand: s.product?.name ?? "" }).catch(() => null) : null;
    const k = keyName(id, t), out = await d.publishDraft({ id, draft: { ...a, description: a.article.description, picture }, target: t, key: k ? d.keys.get(k) : null }); if (!out.ok) return out;
    d.record(id, a, out, t, { ownSite: !site(id) });
    const live = out.live ?? null; if (live && live !== a.url) d.pwrite(id, BLOG_FILE, list(id).map((x) => (x.url === a.url ? { ...x, posts: x.posts.map((p) => JSON.parse(JSON.stringify(p).split(a.url).join(live))) } : x)));
    let line = out.preview?.draft ? out.preview.line : out.preview ? `In the preview ✓ — branch ${out.preview.branch}. It is not live until that branch is merged.` : live ? `Published ✓ — live at ${live}` : `Saved ✓ — the article's file is in ${out.saved}.`, pic = out.picture === true ? " With its cover picture." : out.picture ? ` ${out.picture}` : ""; line += pic + (out.note ? ` ${out.note}` : ""); d.didIt(id, `Article: ${line}`); return { ok: true, live, saved: out.saved ?? null, line };
  }
  /** today's article, for the dashboard: it reads, it never spends */
  function state(id, s) {
    const day = today(), mine = list(id), job = d.board.running(`article:${id}`), last = d.pread(id, LAST_FILE, null), per = s.setup?.articlesPerDay?.perDay ?? 1; const a = mine.filter((x) => x.day === day).at(-1) ?? null; let none = null;
    if (job) none = "it is being written now";
    else if (!a) none = Number(per) === 0 ? "you paused articles (0 a day, in Settings)" : blocked(id, s) ?? (last?.day === day && !last.ok ? last.why : "press \"Write an article now\", or leave the app open: it writes one a day by itself");
    return { article: a, writing: job, none };
  }
  /** once an hour while the app is open: the day's articles of each product whose client set a number */
  async function daily() {
    for (const p of d.products()) { try {
      const id = p.id, s = d.read(id), per = s.setup?.articlesPerDay?.perDay, at = s.setup?.articlesPerDay?.at ?? null;
      /* RR-493 CNT-04: at the chosen time the day's finished articles go out (as drafts, or live: the client's own choice); they are written up to 45 minutes before it */
      if (at && timeHasCome(at) && d.auto(id, s) && target(id)?.kind) { const out = new Set(d.pread(id, "published.json", []).map((x) => x.url)); for (const a of list(id).filter((x) => x.day === today() && !x.low && !x.sentFor && !out.has(x.url) && !out.has(x.live))) { d.pwrite(id, BLOG_FILE, list(id).map((x) => (x.url === a.url ? { ...x, sentFor: at } : x))); const sent = await publish(id, a.url).catch(() => ({ ok: false, why: "something went wrong while sending" })); if (!sent.ok) d.didIt(id, `The article "${a.h1}" did not go out at ${at}: ${sent.why ?? "it was refused"} Open it and press Publish when that is solved.`); } }
      if (at && !timeHasCome(at, new Date(Date.now() + 45 * 60e3))) continue;
      if (!Number.isInteger(per) || per < 1 || blocked(id, s) || d.board.running(`article:${id}`)) continue;
      const made = list(id).filter((x) => x.day === today()).length, last = d.pread(id, LAST_FILE, null); if (made >= per || last?.day === today() && !last.ok) continue; // one failed try a day: it is never paid for twice
      await write(id, { by: "the day's article" });
    } catch { /* the next hour */ } }
  }
  const view = (id, s) => ({ tone: tone(s), tones: TONES.map(({ id: i, name, rule }) => ({ id: i, name, rule })), formats: FORMATS, claims: claims(id, s), site: site(id) ? { site: site(id).site, user: site(id).user, category: site(id).category ?? null } : null, model: ARTICLE.writer, judge: ARTICLE.judge, prices: Boolean(PRICES[ARTICLE.writer]), articles: list(id).slice(-20).reverse().map((a) => ({ url: a.url, title: a.title, h1: a.h1, day: a.day, format: a.format, score: a.score, low: a.low, cost: costLine(a.costUsd), checked: (() => { const f = factReport(a.html, { site: a.url }); return { line: f.line, rows: f.rows.slice(0, 80) }; })(), links: a.links ?? null, live: d.pread(id, "published.json", []).find((x) => x.url === a.url && x.state === "LIVE")?.live ?? null })) });
  function saveClaims(id, rows) { const out = []; for (const r of Array.isArray(rows) ? rows.slice(0, 60) : []) { const c = claimFrom(r); if (c.refused) return { refused: `${clean(r?.text).slice(0, 60) || "A line"}: ${c.refused}` }; out.push(c.claim); } d.pwrite(id, CLAIMS_FILE, { on: new Date().toISOString(), claims: out }); return { ok: true, line: `Saved ✓ — ${out.length} claim${out.length === 1 ? "" : "s"}. Your articles use only these.` }; }
  function saveSite(id, v) {
    if (v.remove === true) { const k = d.keyNameOf("wordpress", `${id}-articles`); if (k && d.keys.status(k).saved) d.keys.remove(k); d.pwrite(id, BLOG_SITE_FILE, null); return { ok: true, line: "Your articles go to the product's own site again." }; }
    const t = { kind: "wordpress", site: clean(v.site), user: clean(v.user), category: /^\d+$/.test(clean(v.category)) ? Number(v.category) : null }, bad = d.checkTarget(t); if (bad) return { refused: bad };
    const k = d.keyNameOf("wordpress", `${id}-articles`), secret = String(v.key ?? "").replace(/\s+/g, ""); if (/[^\x21-\x7e]/.test(secret)) return { refused: "That key holds a hidden character. Copy it again, paste it here, and press Save." };
    if (secret) { const r = d.keys.set(k, secret); if (!r.ok) return { refused: r.why }; } if (!d.keys.status(k).saved) return { refused: "Paste the WordPress application password. It is kept safely on this computer." };
    d.pwrite(id, BLOG_SITE_FILE, t); return { ok: true, line: `Saved ✓ — your articles go to ${t.site} as blog posts.` };
  }
  const latestPosts = (id) => { const a = list(id).at(-1); return a ? { url: d.pread(id, "published.json", []).find((x) => x.url === a.url && x.state === "LIVE")?.live ?? null, title: a.h1, posts: a.posts ?? [] } : null; };
  return { list, find, target, keyName, write, publish, state, daily, view, saveClaims, saveSite, latestPosts, site };
}
