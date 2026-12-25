/* RR-474 items 1–9 and 12 · THE ARTICLE: its formats, its titles, the gate (each rule seen refusing a planted fault), the posts, the one
 * guarantee rule, the product's own claims, the writer's loop on a stand-in AI, and the app's own path. Local only: nothing is published
 * outside this computer and no key is real. */
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GUARANTEE, guaranteeIn } from "../src/page/guarantee.mjs";
import { PROMISE as F37 } from "../src/page/draft-render.mjs";
import { PROMISE as SITE } from "../site/articles.mjs";
import { articleFaults, articlePosts, formatOf, titleFaults, pickTitle, renderArticle, sourcesOf, socialFaults, withText, textAt, pathsOf, TONES, TONE_DEFAULT } from "../desktop/blog-post.mjs";
import { writeArticle, writerSystem, heldFacts, ARTICLE } from "../desktop/blog-writer.mjs";
import { claimsOfProduct, usableClaims, claimFrom } from "../desktop/product-claims.mjs";
import { nextQuestion, recordedQuestions } from "../desktop/articles-app.mjs";
import { asPublishedGuarded, publishDraft, unpublish } from "../desktop/publish.mjs";

const REPO = new URL("../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"), TODAY = "2026-12-19";
const FACTS = [
  { id: "F1", text: "Candidates have 40 minutes to write one letter.", quote: "You have 40 minutes to write one letter based on case notes", url: "https://board.example/writing", source: "The Board", readOn: TODAY, kind: "official" },
  { id: "F2", text: "Two assessors mark each letter on six criteria.", quote: "Each letter is marked by two assessors against six criteria", url: "https://board.example/marking", source: "The Board", readOn: TODAY, kind: "official" },
  { id: "F3", text: "Teachers say a letter must state its purpose in the first lines.", quote: "Always make the purpose of the letter clear in the opening lines", url: "https://school.example/sins", source: "Good School", readOn: TODAY, kind: "teacher" },
  { id: "P1", text: "ExamApp costs $12/month.", quote: "ExamApp costs $12/month.", url: "https://exam.example/", source: "ExamApp", readOn: TODAY, kind: "product" },
  { id: "P2", text: "Rival's price is $24.99/month; ExamApp is $12/month.", quote: "Rival's price is $24.99/month; ExamApp is $12/month.", url: "https://rival.example/", source: "Rival", readOn: TODAY, kind: "compare" },
];
const ASKED = [{ id: "Q1", question: "What are common exam writing mistakes nurses make?" }, { id: "Q2", question: "How long is the exam writing test?" }, { id: "Q3", question: "Who marks the exam letter?" }];
const mistake = (h2, why) => ({ counted: true, h2, blocks: [{ type: "p", text: "You know the patient. Your reader does not, and they have one minute.", items: [] }, { type: "why", text: why, items: [] }, { type: "fix", text: "Ask what this reader must do next. Keep that. Cut the rest.", items: [] }] });
export const good = () => ({
  format: "mistakes", tone: "bold", audience: "nurses", keyword: "exam writing mistakes", question: ASKED[0].question, questionShown: ASKED[0].question,
  title: "3 Exam Writing Mistakes That Sink Good Nurses (Fix Them)", h1: "Stop Losing Exam Writing Marks: 3 Mistakes That Sink Good Nurses",
  description: "You know the clinical side. These 3 writing habits are what cost you the grade. See each one, why it hurts, and the fix.",
  hook: ["You can run a ward at night. So why does one letter keep beating you?", "Because the exam does not mark how good a nurse you are, and every lost mark costs you time.", "By the end you'll know exactly which habits to drop and what to write instead."],
  answer: "The mistakes that cost nurses most are copying the case notes, hiding the purpose and forgetting the request. [Two assessors mark each letter on six criteria](F2), and each habit hurts more than one of them. Fix these before you touch your grammar, because a clear letter does its job even with small slips.",
  softCta: "Want to test yourself first? Try one letter in ExamApp.", verdict: "", table: null,
  sections: [mistake("You copy the case notes", "You get [40 minutes to write one letter](F1). Copying burns them."), { ...mistake("You hide the purpose", "Teachers at Good School say it plainly: [\"make the purpose of the letter clear in the opening lines\"](F3)."), blocks: [...mistake("x", "Teachers say: [\"make the purpose of the letter clear in the opening lines\"](F3).").blocks, { type: "before", text: "I am writing about Mrs Hill, a 72-year-old woman who was admitted on Monday.", items: [] }, { type: "after", text: "I am writing to ask you to continue wound care for Mrs Hill, who goes home today.", items: [] }] }, mistake("You forget the request", "A reader who finds no request does nothing. That is the mistake that will cost you a pass."),
    { counted: false, h2: "Check this before you submit", blocks: [{ type: "numbers", text: "", items: ["Is the purpose in the first two lines?", "Does every sentence help the reader act?", "Is the request at the end?"] }] }],
  mainCta: "ExamApp marks your letter the moment you submit it, and [it costs $12 a month](P1).", finalCta: "Write your next letter today.",
  faq: [{ askedId: "Q1", question: ASKED[0].question, answer: "Copying the notes, hiding the purpose and leaving out the request. [Six criteria](F2) punish all three." }, { askedId: "Q2", question: "How long is the exam writing test?", answer: "You have [40 minutes to write](F1) one letter." }, { askedId: "Q3", question: "Who marks the exam letter?", answer: "[Two assessors](F2) do." }],
  social: { linkedin: "You can run a ward at night and still lose writing marks.\n\nIt is rarely your English. It is 3 habits:\n→ copying the notes\n→ hiding the purpose\n→ no request\n\nEach one, with the fix: [link]\n\n#Nursing #Exam", facebook: "A letter that never says what it wants gets nothing done. That is one of 3 habits that sink good nurses. The others, with fixes: [link]", pinterest: { title: "Exam Writing: 3 Mistakes That Sink Good Nurses", description: "Three writing habits that cost nurses marks, each with a fix and an example. Includes a short check before you submit.", board: "Exam Writing Tips", alt: "A checklist of three writing mistakes" } },
});
const OPTS = { facts: FACTS, asked: ASKED, product: "ExamApp", year: 2026 };
const ids = (a, o = OPTS) => [...new Set(articleFaults(a, o).map((f) => f.id))];
const set = (path, text) => { const a = good(); assert.notEqual(textAt(a, path), undefined, path); return withText(a, path, text); };

test("ITEM 5 · one guarantee rule: a warning passes, a guarantee never does; every filter is the same rule", () => {
  for (const ok of ["This is the mistake that will cost you a pass.", "Nobody can guarantee a rank or a pass.", "We do not guarantee any score.", "One slip can cost you the grade.", "Google will not rank a page with no answer.", "Be sure to check your score.", "You'll pass the patient to the next nurse.", "You'll know for sure which results to send.", "Stop losing marks.", "The first page of the letter matters."]) assert.equal(guaranteeIn(ok), null, ok);
  for (const bad of ["We guarantee a pass.", "Guaranteed B in six weeks", "Pass guaranteed", "This page is guaranteed to rank first.", "this page will rank first", "You will pass the exam first time.", "You'll score 350 with this.", "100% pass rate", "You are sure to pass.", "we guarantee a top of google result", "Your page will be cited by AI", "You'll get a B in Writing"]) assert.ok(guaranteeIn(bad), bad);
  assert.equal(F37, GUARANTEE); assert.equal(SITE, GUARANTEE);
  for (const f of ["src/page/social-posts.mjs", "desktop/seo-more.mjs"]) assert.match(readFileSync(join(REPO, f), "utf8"), /const PROMISE = GUARANTEE;/);
});

test("ITEM 1 + 3 · the format comes from what was asked; a title follows a formula, 40–60 characters, never the raw question; the best of five is kept", () => {
  const F = { "OET vs IELTS for nurses": "vs", "Is OET easier or harder than IELTS?": "vs", "Is OET better than IELTS?": "vs", "Why do nurses fail OET writing?": "mistakes", "Common OET speaking mistakes": "mistakes", "Is OET worth it?": "verdict", "Is it true that OET is only for doctors?": "myth", "How do I start an OET letter?": "howto" };
  for (const [q, f] of Object.entries(F)) assert.equal(formatOf(q), f, q);
  assert.equal(formatOf("How do I start an OET letter?", { hasStory: true }), "story");
  const o = { keyword: "OET vs IELTS", question: "Is OET better than IELTS?" };
  assert.deepEqual(titleFaults("OET vs IELTS for Nurses: The Honest Verdict (UK Rules)", o), []);
  assert.match(titleFaults("Is OET better than IELTS?", o).join(), /raw search question/); assert.match(titleFaults("OET vs IELTS: verdict", o).join(), /21 characters/);
  assert.match(titleFaults("OET vs IELTS: The Secret Trick Nobody Told You About", o).join(), /banned title word/); assert.match(titleFaults("Some thoughts about OET and IELTS for working nurses", o).join(), /none of the title formulas/);
  assert.match(titleFaults("The Only OET App That Marks Your Letters at Once, Today", o).join(), /dated comparison/); assert.deepEqual(titleFaults("The Only OET App That Marks Your Letters at Once, Today", { ...o, compareProved: true }), []);
  const p = pickTitle([{ title: "OET vs IELTS", h1: "a" }, { title: "OET vs IELTS for Nurses: The Honest Verdict (UK Rules)", h1: "b" }, { title: "Amazing OET vs IELTS guide for every nurse in the world", h1: "c" }], { ...o, format: "vs" }); assert.equal(p.chosen.h1, "b"); assert.equal(p.rows.length, 3);
});

test("ITEM 12 · THE GATE: a good article passes; each rule refuses its own planted fault", () => {
  assert.deepEqual(articleFaults(good(), OPTS), []);
  const R = {
    "no hook": [{ ...good(), hook: [] }, "HOOK"], "a long first line": [set("hook.0", "You can run a whole ward at three in the morning with two staff down and a queue at the door, and still one letter beats you."), "HOOK"],
    "the boilerplate opener": [set("hook.0", "Your 12 questions answered below, each with its source."), "OPENER"], "an opener like a machine": [set("hook.0", "In this article you will learn about mistakes."), "OPENER"],
    "a short title": [set("title", "3 Exam Mistakes That Sink Nurses"), "TITLE"], "a title that breaks its promise": [set("title", "7 Exam Writing Mistakes That Sink Good Nurses (Fix Them)"), "PROMISE_KEPT"],
    "a short answer": [set("answer", "Copying the notes. [Two assessors](F2) see it."), "ANSWER"], "an answer with no source": [set("answer", good().answer.replace("[Two assessors mark each letter on six criteria](F2)", "Two assessors mark each letter on many criteria")), "ANSWER"],
    "a number with no source": [set("sections.0.blocks.0.text", "Most nurses lose 15 marks here."), "NUMBER"], "a number from another fact": [set("sections.0.blocks.1.text", "You get [45 minutes to write one letter](F1)."), "NUMBER"], "a number in a post with no source": [set("social.facebook", "90 nurses in 100 do this. Read: [link]"), "SOCIAL"],
    "a fact that is not there": [set("sections.0.blocks.1.text", "You get [little time](F9)."), "SOURCE"], "a link of its own": [set("sections.0.blocks.1.text", "You get [little time](https://x.example)."), "SOURCE"], "changed quoted words": [set("sections.1.blocks.1.text", "Teachers say: [\"hide the purpose of the letter until the last line\"](F3)."), "QUOTE"],
    "a guarantee": [set("finalCta", "Start today and you will pass the exam."), "GUARANTEE"], "a guaranteed grade": [set("sections.0.blocks.2.text", "Do this for a guaranteed grade."), "GUARANTEE"], "studies show": [set("sections.0.blocks.2.text", "Studies show short letters win."), "VAGUE"], "a source in the sentence": [set("sections.0.blocks.2.text", "Keep it short (Source: The Board)."), "SOURCE_TEXT"],
    "a comparison with no proof": [set("sections.0.blocks.2.text", "ExamApp is better than any other app."), "COMPARE"], "made-up urgency": [set("finalCta", "Hurry, offer ends tonight."), "URGENCY"], "no FAQ": [{ ...good(), faq: [] }, "FAQ"], "a question nobody asked": [set("faq.1.askedId", "Q9"), "FAQ"], "an FAQ answer with no link": [set("faq.2.answer", "Two people do."), "FAQ"],
    "an empty heading": [set("sections.0.h2", "Introduction"), "HEADING"], "no example": [{ ...good(), sections: good().sections.map((s) => ({ ...s, blocks: s.blocks.filter((b) => !["before", "after"].includes(b.type)) })) }, "EXAMPLE"], "no claim in the offer": [set("mainCta", "ExamApp is here for you."), "OFFER"], "a heavy style": [set("sections.0.blocks.2.text", "Our revolutionary, amazing method."), "MARKETESE"],
    "a vs with no table": [{ ...good(), format: "vs", verdict: "Take the exam." }, "PROMISE_KEPT"], "a long LinkedIn line": [set("social.linkedin", `${"word ".repeat(30)}\n[link]`), "SOCIAL"], "bait": [set("social.facebook", "Comment YES if this is you. [link]"), "SOCIAL"],
  };
  for (const [name, [a, id]] of Object.entries(R)) assert.ok(ids(a).includes(id), `${name}: expected ${id}, got ${ids(a).join(", ") || "nothing"}`);
  assert.equal(ids(set("sections.0.blocks.2.text", "ExamApp is [less than half the price of Rival](P2).")).length, 0, "a comparison with its dated source was refused");
  assert.deepEqual(ids(set("sections.1.blocks.2.text", "The classic is \"adviced\". Advice is the noun and advise is the verb, so write [\"the purpose\"](F3).")), [], "the words between two short quotations were taken for a quotation");
  assert.deepEqual(pathsOf(good(), "the direct answer"), ["answer"]); assert.deepEqual(pathsOf(good(), "the Facebook post"), ["social.facebook"]);
});

test("ITEM 7 + 8 · the page: each fact links inline, the sources stand at the end, its record on the link; nothing like \"(Source: …)\"; three posts, each with the article's address", () => {
  const a = good(), url = "https://exam.example/blog/x", html = renderArticle(a, { facts: FACTS, cta: { label: "Try it", href: "https://exam.example/signup" }, url, on: TODAY, author: "ExamApp" });
  assert.match(html, /<a class="cite" href="https:\/\/board\.example\/marking" data-claim-id="F2"[^>]*>Two assessors mark each letter on six criteria<\/a>/); assert.doesNotMatch(html, /\(Source:|questions answered below|\]\(F\d/);
  assert.match(html, /<h2>Sources<\/h2>[\s\S]*The Board<\/a>, read 2026-12-19[\s\S]*Good School<\/a> \(teachers&#39; view\)|teachers' view/); assert.equal(sourcesOf(a, FACTS).length, 4);
  assert.ok(html.indexOf("You can run a ward") < html.indexOf("data-answer") && html.indexOf("data-answer") < html.indexOf("Mistake 1:")); assert.match(html, /Mistake 3: You forget the request/); assert.match(html, /"@type":"BlogPosting"/); assert.match(html, /"@type":"FAQPage"/); assert.match(html, /data-cta>/);
  const out = asPublishedGuarded(html, url); assert.doesNotMatch(out, /noindex/, "a finished article went out noindex"); assert.match(out, /rel="canonical" href="https:\/\/exam\.example\/blog\/x"/);
  const posts = articlePosts(a, url); assert.deepEqual(posts.map((p) => p.network), ["LinkedIn", "Facebook", "Pinterest"]); for (const p of posts) { assert.ok(p.text.includes(url), p.network); assert.doesNotMatch(p.text, /\[link\]|Source:|checked \d/); } assert.deepEqual(socialFaults(a), []);
});

test("ITEM 2 · the writer's orders: BOLD unless the client chose another tone; the whole list of what is banned, and nothing more", () => {
  assert.equal(TONE_DEFAULT, "bold"); assert.deepEqual(TONES.map((t) => t.id), ["calm", "confident", "bold", "fearless"]);
  const s = writerSystem({ tone: TONES[2], format: "mistakes", year: 2026, product: "ExamApp" });
  for (const x of ["no false facts, no invented numbers, fees, dates or rules, and no guaranteed rank, score or pass. Nothing else is banned.", "40 to 60 words", "exactly 3 strings", "five candidates", "TONE — Bold"]) assert.ok(s.includes(x), x);
});

test("ITEM 9 · the product's own claims: AlmiOET's come with their page and day; a comparison read too long ago is left out; the client's list replaces the seed", () => {
  const seed = claimsOfProduct({ site: "https://almioet.almiworld.com", today: TODAY }); assert.ok(seed.length >= 9 && seed.every((c) => /^https:/.test(c.url) && /^2026-12-(1\d|26)$/.test(c.readOn))); assert.ok(seed.every((c) => !/\$12\b/.test(c.text)), "AlmiOET costs $15 since 26 Dec 2026"); assert.ok(seed.some((c) => /AlmiOET costs \$15\/month/.test(c.text)) && seed.some((c) => c.kind === "compare" && /\$24\.99/.test(c.text)));
  assert.equal(usableClaims({ site: "https://almioet.almiworld.com", today: "2027-06-01" }).some((c) => c.kind === "compare"), false, "an old comparison was used");
  assert.deepEqual(usableClaims({ saved: { claims: [{ kind: "product", text: "It is free.", url: "https://a.example", source: "a", readOn: TODAY }] }, today: TODAY }).map((c) => [c.id, c.text]), [["P1", "It is free."]]);
  assert.match(claimFrom({ text: "We are the best", url: "nowhere", readOn: TODAY }).refused, /full web address/); assert.ok(claimFrom({ text: "We are the best in town", url: "https://a.example/x", readOn: TODAY }).claim, "a strong claim with its source was refused");
});

test("ITEM 1 · the next question: never one already written; a comparison or a mistake comes before a plain how-to", () => {
  const qs = recordedQuestions({ pages: { plan: [{ question: "How do I book the OET?", alsoAsked: ["Is OET better than IELTS?", "oet fee"] }] }, asked: [{ text: "How do I book the OET?" }] }); assert.deepEqual(qs.map((q) => q.question), ["How do I book the OET?", "Is OET better than IELTS?"]);
  assert.equal(nextQuestion(qs, []).question, "Is OET better than IELTS?"); assert.equal(nextQuestion(qs, [{ question: "is OET better than the IELTS" }]).question, "How do I book the OET?"); assert.equal(nextQuestion([], []), null);
  const held = heldFacts("OET writing letter nurses", [{ question: "How long is OET writing?", text: "The OET Writing letter takes 45 minutes.", link: "https://oet.example/w", source: "OET", readOn: TODAY, official: true }, { question: "Parking", text: "The car park opens at eight every day.", link: "https://x.example", source: "x", readOn: TODAY }]); assert.equal(held.length, 1); assert.equal(held[0].kind, "official");
});

/* ── a stand-in AI: it answers each kind of request in order ── */
const draftOf = (a, titles = [{ formula: "sink", title: a.title, h1: a.h1 }]) => { const { format, tone, audience, keyword, question, title, h1, ...rest } = a; return { ...rest, titles, table: rest.table ?? { caption: "", columns: [], rows: [] } }; };
const SCORES = (n) => Object.fromEntries(["stop", "line1", "stakes", "promise", "example", "voice", "act"].map((k, i) => [k, i < n % 7 ? Math.floor(n / 7) + 1 : Math.floor(n / 7)]));
function standIn(plan) {
  const asked = [], reply = (body) => {
    const sys = String(body.system), kind = body.tools ? "search" : /^You take facts from ONE/.test(sys) ? "facts" : /^You judge one blog article/.test(sys) ? "judge" : /YOUR TASK NOW: the article is written/.test(sys) ? "repair" : /YOUR TASK NOW/.test(sys) ? "hook" : "write"; asked.push({ kind, model: body.model, body });
    const q = plan[kind] ?? []; const x = q.length > 1 ? q.shift() : q[0]; const usage = { input_tokens: 1000, output_tokens: 1000, ...(kind === "search" ? { server_tool_use: { web_search_requests: 2 } } : {}) };
    return kind === "search" ? { model: body.model, stop_reason: "end_turn", usage, content: [{ type: "web_search_tool_result", content: x.map((url) => ({ type: "web_search_result", url, title: "t" })) }, { type: "text", text: `${x.join("\n")}\nhttps://invented.example/never-searched` }] } : { model: body.model, stop_reason: "end_turn", usage, content: [{ type: "text", text: JSON.stringify(x) }] };
  };
  return { asked, fetchImpl: async (u, o) => { const body = JSON.parse(o.body); return { ok: true, status: 200, json: async () => reply(body) }; }, reply };
}
const RUN = { key: "fake", question: ASKED[0].question, format: "mistakes", audience: "nurses", keyword: "exam writing mistakes", product: { name: "ExamApp", what: "an app" }, claims: FACTS.slice(3), asked: ASKED.slice(1), officialHosts: new Set(["board.example"]), today: TODAY };
const SIX = [...FACTS.slice(0, 3), ...[4, 5, 6].map((n) => ({ ...FACTS[2], id: `F${n}`, text: `Teachers give another tip about the letter, part ${"abc"[n - 4]}.` }))];

test("ITEM 2 + 6 · the writer's loop: a fault is sent back as places to rewrite; a sentence the sheet does not carry goes; a low hook is written once more and the better stays; every cost is counted", async () => {
  /* a number with no source, then an unproved sentence, then a low hook */
  const bad = withText(good(), "sections.0.blocks.0.text", "Most nurses lose 15 marks here."), ok = { path: "sections.0.blocks.0.text", text: "Most notes are there to distract you." };
  const better = { titles: [{ formula: "stop", title: "Stop Losing Exam Writing Marks: 3 Mistakes Nurses Make", h1: "Stop Losing Exam Writing Marks: 3 Mistakes Nurses Make" }], hook: ["Stop copying your case notes. They are sinking you.", good().hook[1], good().hook[2]] };
  const ai = standIn({ write: [draftOf(bad)], repair: [{ edits: [ok, { path: "title", text: "a place that was not open" }] }, { edits: [{ path: "sections.2.blocks.1.text", text: "A reader who finds no request does nothing." }] }], judge: [{ scores: SCORES(8), weakest: "the first line", unsupported: [{ path: "sections.2.blocks.1.text", sentence: "A reader…", why: "not there" }] }, { scores: SCORES(8), weakest: "the first line", unsupported: [] }, { scores: SCORES(13), weakest: "", unsupported: [] }], hook: [better] });
  const used = [], r = await writeArticle({ ...RUN, facts: SIX, fetchImpl: ai.fetchImpl, onUsage: (u) => used.push(u) });
  assert.equal(r.ok, true, r.why); assert.deepEqual(ai.asked.map((x) => x.kind), ["write", "repair", "judge", "repair", "judge", "hook", "judge"]);
  assert.equal(textAt(r.article, "sections.0.blocks.0.text"), ok.text); assert.equal(r.article.title, better.titles[0].title, "the stronger title was not kept"); assert.equal(r.scoreBefore, 8); assert.equal(r.score, 13); assert.equal(r.low, false);
  assert.ok(ai.asked.filter((x) => x.kind === "judge").every((x) => x.model === ARTICLE.judge && /sonnet/.test(x.model))); assert.equal(used.length, 7); assert.ok(used.every((u) => u.route === "article"));
  assert.ok(Math.abs(r.costUsd.total - (4 * (0.004 + 0.02) + 3 * (0.002 + 0.01))) < 1e-9, JSON.stringify(r.costUsd));
  /* a worse second title never replaces the first */
  const ai2 = standIn({ write: [draftOf(good())], judge: [{ scores: SCORES(9), weakest: "x", unsupported: [] }, { scores: SCORES(7), weakest: "x", unsupported: [] }], hook: [better] }), r2 = await writeArticle({ ...RUN, facts: SIX, fetchImpl: ai2.fetchImpl }); assert.equal(r2.ok, true); assert.equal(r2.article.title, good().title); assert.equal(r2.score, 9); assert.equal(r2.low, true);
  /* a fault that never goes: no article, and why */
  const ai3 = standIn({ write: [draftOf(bad)], repair: [{ edits: [] }], judge: [{ scores: SCORES(14), weakest: "", unsupported: [] }] }), r3 = await writeArticle({ ...RUN, facts: SIX, fetchImpl: ai3.fetchImpl }); assert.equal(r3.ok, false); assert.match(r3.why, /number 15 has no source/); assert.equal(ai3.asked.some((x) => x.kind === "judge"), false);
});

test("ITEM 2 · research: only an address the search returned, only a sentence that stands on the page, only its numbers; too little proved = no article", async () => {
  const page = `<p>${FACTS[0].quote}. ${FACTS[1].quote}. ${FACTS[2].quote}.</p>`, read = async (u) => { seen.push(u); return u.includes("closed") ? { ok: false, why: "its robots.txt asks us not to read it" } : { ok: true, url: u, title: "Writing | The Board", text: page.replace(/<[^>]+>/g, " ") }; }, seen = [];
  const f = (text, quote) => ({ text, quote, kind: "rule" }), ai = standIn({ search: [["https://board.example/writing", "https://closed.example/x", "https://www.facebook.com/x"]], facts: [{ facts: [f(FACTS[0].text, FACTS[0].quote), f("Candidates have 55 minutes to write one letter.", FACTS[0].quote), f("The letter is marked by robots in a secret room.", "The letter is marked by robots in a secret room every night"), f(FACTS[1].text, FACTS[1].quote)] }] });
  const r = await writeArticle({ ...RUN, read, fetchImpl: ai.fetchImpl }); assert.equal(r.ok, false); assert.match(r.why, /Not enough could be proved/); assert.deepEqual(seen.sort(), ["https://board.example/writing", "https://closed.example/x"]); assert.ok(r.notes.some((n) => /robots/.test(n.why))); assert.ok(r.costUsd.research > 0.02 && r.costUsd.write === 0);
});

test("ITEM 10 · WordPress: an article is a blog post with its headline as title; its undo takes back the same post; a page stays a page", async () => {
  const calls = [], fetchImpl = async (u, o) => { calls.push({ u, b: JSON.parse(o.body) }); return { ok: true, status: 201, json: async () => ({ id: 7, link: "https://blog.example/x/" }) }; }, target = { kind: "wordpress", site: "https://blog.example", user: "u", category: 4 };
  const html = renderArticle(good(), { facts: FACTS, cta: { label: "Try it", href: "https://exam.example/" }, url: "https://blog.example/x", on: TODAY, author: "ExamApp" }), d = { kind: "blog", url: "https://blog.example/x", title: good().title, h1: good().h1, description: good().description, html, readyAsDraft: true };
  const out = await publishDraft({ draft: d, target, key: "k", fetchImpl }); assert.equal(out.live, "https://blog.example/x/"); assert.match(calls[0].u, /\/wp-json\/wp\/v2\/posts$/); assert.equal(calls[0].b.title, good().h1); assert.deepEqual(calls[0].b.categories, [4]); assert.doesNotMatch(calls[0].b.content, /<h1|not published/);
  await unpublish({ record: { remote: out.remote }, target, key: "k", fetchImpl }); assert.match(calls[1].u, /\/wp\/v2\/posts\/7$/); await publishDraft({ draft: { ...d, kind: undefined }, target, key: "k", fetchImpl }); assert.match(calls[2].u, /\/wp\/v2\/pages$/);
});

test("IN THE APP: write an article with the client's own key, read it, see its posts and cost, choose a tone; it publishes only after approval, to the articles' own WordPress site; opening the card never spends", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rr474-app-")), kp = generateKeyPairSync("ed25519"); writeFileSync(join(dir, "licence-public.pem"), kp.publicKey.export({ type: "spki", format: "pem" }));
  const ai = standIn({ search: [[]], facts: [{ facts: [] }], write: [draftOf(good())], judge: [{ scores: SCORES(13), weakest: "", unsupported: [] }] }), wpCalls = [];
  const listen = (h) => new Promise((ok) => { const s = createServer(h); s.listen(0, "127.0.0.1", () => ok({ s, url: `http://127.0.0.1:${s.address().port}` })); }), bodyOf = async (q) => { let t = ""; for await (const c of q) t += c; try { return t ? JSON.parse(t) : {}; } catch { return { binary: true }; } };
  const A = await listen(async (q, r) => { const b = await bodyOf(q); r.setHeader("content-type", "application/json"); r.end(JSON.stringify(ai.reply(b))); }), W = await listen(async (q, r) => { wpCalls.push({ url: q.url, method: q.method, body: await bodyOf(q) }); r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ id: 9, link: `${W.url}/live-article/` })); }), C = await listen((q, r) => { r.setHeader("content-type", "text/html"); r.end("<!doctype html><title>ExamApp</title><h1>ExamApp</h1>"); });
  const { makeOwnerLicence } = await import("../services/licence/service.mjs");
  writeFileSync(join(dir, "config.json"), JSON.stringify({ testSecretsInMemory: true, testAllowLocalSites: true, testOffline: true, keysDir: dir, downloadsDir: join(dir, "downloads"), owner: makeOwnerLicence({ privateKeyPem: kp.privateKey.export({ type: "pkcs8", format: "pem" }), now: Date.now() }), licenceUrl: "http://127.0.0.1:9/", updateChannelUrl: "http://127.0.0.1:9/", aiApiBase: A.url, testPublishBase: W.url, toasts: false }));
  const p = spawn(process.execPath, [join(REPO, "desktop", "main.mjs"), `--data=${dir}`], { stdio: "ignore", windowsHide: true });
  try {
    for (let i = 0; i < 100 && !existsSync(join(dir, "run.json")); i++) await new Promise((r) => setTimeout(r, 100));
    const url = `http://127.0.0.1:${JSON.parse(readFileSync(join(dir, "run.json"), "utf8")).port}`, post = (x, o) => fetch(url + x, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) }).then((r) => r.json()), get = (x) => fetch(url + x).then((r) => r.json());
    const id = (await post("/api/products", { name: "ExamApp", site: C.url, goal: { grow: "website", hasWebsite: true } })).product?.id; assert.ok(id, "no product"); const B = `/api/products/${id}`;
    await post(`${B}/setup`, { id: "goal", value: { grow: "website", hasWebsite: true } }); await post(`${B}/setup`, { id: "product", value: { name: "ExamApp", site: C.url, what: "ExamApp helps nurses.", ctaLabel: "Try it", ctaHref: "https://exam.example/signup" } });
    const want = { question: ASKED[0].question, format: "mistakes" };
    assert.match((await post(`${B}/feature/articles`, want)).article.none, /connect your Claude or ChatGPT key/); await post(`${B}/setup`, { id: "aiConnection", value: { provider: "anthropic", key: "sk-fake-rr474" } });
    const set1 = await post(`${B}/setup`, { id: "articlesPerDay", value: { perDay: 1, tone: "fearless" } }); assert.ok(!set1.refused, set1.refused); assert.match((await post(`${B}/setup`, { id: "articlesPerDay", value: { perDay: 1, tone: "rude" } })).refused, /four tones/); assert.equal((await get(`${B}/articles/where`)).tone, "fearless");
    await post(`${B}/articles/claims`, { claims: FACTS.slice(3).map(({ text, url: u, source, readOn, kind }) => ({ text, url: u, source, readOn, kind })) });
    const n0 = ai.asked.length; await post(`${B}/feature/articles`, { open: true }); await get(`${B}/articles/today`); assert.equal(ai.asked.length, n0, "opening the card spent money");
    /* the facts the product already holds carry this article */
    writeFileSync(join(dir, "products", id, "pages.json"), JSON.stringify({ plan: SIX.map((f, i) => ({ kind: "NEW", question: "common exam writing mistakes nurses make in the letter", alsoAsked: i ? [] : ASKED.slice(1).map((q) => q.question), answers: [{ claimId: f.id, text: `${f.text}`, quote: f.quote, link: f.url, source: f.source, readOn: f.readOn, official: f.kind === "official" }] })), drafts: [] }));
    const go = await post(`${B}/feature/articles`, want); assert.ok(go.article, JSON.stringify(go)); let t; for (let i = 0; i < 100; i++) { t = await get(`${B}/articles/today`); if (!t.writing) break; await new Promise((r) => setTimeout(r, 100)); }
    const last = JSON.parse(readFileSync(join(dir, "products", id, "article-last.json"), "utf8")); assert.equal(t.state, "ready", JSON.stringify(last)); assert.equal(t.score, 13); assert.deepEqual(t.posts.map((x) => x.network), ["LinkedIn", "Facebook", "Pinterest"]); assert.ok(last.costUsd.total > 0);
    assert.ok(ai.asked.find((x) => x.kind === "write").body.system.includes("TONE — Fearless")); const html = await fetch(`${url}${B}/draft?url=${encodeURIComponent(t.url)}`).then((r) => r.text()); assert.match(html, /data-article/); assert.match(await fetch(`${url}${B}/articles/export?url=${encodeURIComponent(t.url)}&format=md`).then((r) => r.text()), /^# Stop Losing Exam/);
    assert.equal(wpCalls.length, 0, "an article went out before it was approved"); assert.match((await post(`${B}/publish/draft`, { url: t.url })).why, /choose where your articles/);
    assert.match((await post(`${B}/articles/site`, { site: W.url, user: "u" })).refused, /application password/); assert.ok((await post(`${B}/articles/site`, { site: W.url, user: "u", key: "abcd efgh" })).ok);
    const pub = await post(`${B}/publish/draft`, { url: t.url }); assert.equal(pub.ok, true, pub.why); assert.equal(wpCalls[0].url, "/wp-json/wp/v2/posts"); assert.equal(wpCalls[0].body.status, "publish"); assert.equal((await get(`${B}/articles/today`)).state, "published");
    assert.ok((await get(`${B}/articles/today`)).posts.every((x) => x.text.includes("/live-article/")), "a post still points at the draft's address"); assert.match((await post(`${B}/publish/draft`, { url: t.url })).why, /already published/);
    assert.equal((await post(`${B}/publish/undo`, { url: t.url })).ok, true); assert.equal(wpCalls.at(-1).url, "/wp-json/wp/v2/posts/9");
    const soc = await get(`${B}/social-links`); assert.ok(soc.posts.some((x) => x.network === "pinterest" && /Board:/.test(x.text)));
  } finally { p.kill(); for (const x of [A, W, C]) x.s.close(); await new Promise((r) => setTimeout(r, 200)); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});
