/**
 * RR-493 · a ChatGPT key writes everything a Claude key does (and goes to OpenAI only); the app's own live pages are never taken for the
 * client's existing pages (a page that went up one day and down the next); a link to a page that was taken down is taken out. Local only.
 */
import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { aiBridge, LONG, toOpenAi, fromOpenAi, strictOk, BRIDGE } from "../desktop/ai-bridge.mjs";
import { aiWebSearch } from "../desktop/ai-search.mjs";
import { writeCaptionsAI } from "../desktop/social-app.mjs";
import { altFromImage } from "../desktop/seo-more.mjs";
import { costOf } from "../desktop/ai-coach.mjs";
import { withoutAppPages, unlinkDead } from "../desktop/publish.mjs";
import { seoPages } from "../desktop/seo-pages.mjs";

const KEY = "made-up-chatgpt-key";
const said = (text, more = {}) => ({ model: "gpt-6.1-terra-2026-11-20", status: "completed", usage: { input_tokens: 1000, output_tokens: 200 }, output: [{ type: "message", content: [{ type: "output_text", text, annotations: more.cites ?? [] }] }, ...(more.out ?? [])] });
const stand = (answer) => { const sent = [], b = aiBridge({ fetchImpl: async (u, i) => { sent.push({ u: String(u), headers: new Headers(i?.headers), body: i?.body ? JSON.parse(i.body) : null }); const a = typeof answer === "function" ? answer(sent.length) : answer; return new Response(JSON.stringify(a.body ?? a), { status: Number.isInteger(a.status) ? a.status : 200, headers: { "content-type": "application/json" } }); } }); return { b, sent }; };

test("1 · CAPTIONS WITH A CHATGPT KEY: sent to OpenAI only, the key never in Claude's header; the answer passes the same five checks; the model that wrote is named and priced", async () => {
  const { b, sent } = stand(said(JSON.stringify({ captions: [{ caption: "Make sourdough at home in 3 easy steps. Save this for later! #sourdough #baking #breadtok", why: "says the result first" }] })));
  b.own(KEY);
  const r = await writeCaptionsAI({ provider: "anthropic", key: KEY, platform: "tiktok", niche: "sourdough baking", fetchImpl: b.fetch });
  assert.equal(r.ok, true, r.why); assert.equal(r.captions.length, 1); assert.ok(r.captions[0].check);
  assert.equal(sent.length, 1); assert.equal(sent[0].u, BRIDGE.url);
  assert.equal(sent[0].headers.get("x-api-key"), null); assert.ok(sent[0].headers.get("authorization").endsWith(KEY));
  assert.equal(sent[0].body.text.format.strict, true); assert.equal(sent[0].body.store, false);
  assert.match(r.basedOn, /gpt-6\.1-terra/); assert.equal(r.usage.model, "gpt-6.1-terra");
  assert.ok(Math.abs(costOf(r.usage) - (1000 * 1 + 200 * 5) / 1e6) < 1e-12, "counted at the price of the model that wrote");
});

test("2 · A CHATGPT KEY NEVER LEAVES FOR ANOTHER ADDRESS: a request that cannot be turned is refused here; a Claude key passes untouched to Claude", async () => {
  const { b, sent } = stand({ content: [] }); b.own(KEY);
  const bad = await b.fetch("https://api.anthropic.com/v1/models", { headers: { "x-api-key": KEY } }); assert.equal(bad.status, 400); assert.equal(sent.length, 0);
  const tool = await b.fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": KEY }, body: JSON.stringify({ model: "claude-opus-5-5", messages: [{ role: "user", content: "x" }], tools: [{ type: "code_execution", name: "c" }] }) }); assert.equal(tool.status, 400); assert.equal(sent.length, 0);
  await b.fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": "a-claude-key" }, body: "{\"a\":1}" }); assert.equal(sent.length, 1); assert.match(sent[0].u, /api\.anthropic\.com/); assert.deepEqual(sent[0].body, { a: 1 });
});

test("3 · WEB SEARCH: the pages OpenAI read come back as results, blocked sites left out, the search counted; a figure with no cited words is refused by the app's own check", async () => {
  const { b, sent } = stand(said("The test lasts 45 minutes.", { cites: [{ type: "url_citation", url: "https://body.example/test", title: "The test | Body" }, { type: "url_citation", url: "https://www.youtube.com/watch?v=1", title: "v" }], out: [{ type: "web_search_call", action: { type: "search", sources: [{ type: "url", url: "https://body.example/fees" }] } }] })); b.own(KEY);
  const r = await aiWebSearch({ key: KEY, question: "How long is it?", fetchImpl: b.fetch, blocked: ["youtube.com"] });
  assert.deepEqual(r.results.map((x) => x.url), ["https://body.example/test", "https://body.example/fees"]); assert.deepEqual(r.cites.map((x) => x.url), ["https://body.example/test"]);
  assert.equal(r.usage.searches, 1); assert.deepEqual(sent[0].body.tools, [{ type: "web_search" }]); assert.equal(sent[0].body.max_tool_calls, 2);
});

test("4 · PICTURES, a cut answer, a refused key, a retired model: each said as it is", async () => {
  const pic = stand(said(JSON.stringify({ alt: "A red bicycle against a white wall.", decorative: false }))); pic.b.own(KEY);
  const a = await altFromImage({ key: KEY, imageUrl: "https://x.example/a.png", fetchImpl: pic.b.fetch }); assert.equal(a.alt, "A red bicycle against a white wall."); assert.equal(pic.sent[0].body.input[0].content[0].image_url, "https://x.example/a.png");
  assert.equal(fromOpenAi({ status: "incomplete", output: [] }, "m").stop_reason, "max_tokens"); assert.equal(fromOpenAi({ output: [{ type: "message", content: [{ type: "refusal", refusal: "no" }] }] }, "m").stop_reason, "refusal");
  const no = stand({ status: 401, body: { error: { code: "invalid_api_key", message: "shows part of the key" } } }); no.b.own(KEY); const r = await writeCaptionsAI({ provider: "anthropic", key: KEY, platform: "tiktok", niche: "x", fetchImpl: no.b.fetch }); assert.equal(r.ok, false); assert.match(r.why, /refused the key/);
  const gone = stand((n) => (n === 1 ? { status: 404, body: {} } : said("{\"captions\":[]}"))); gone.b.own(KEY); await writeCaptionsAI({ provider: "anthropic", key: KEY, platform: "tiktok", niche: "x", fetchImpl: gone.b.fetch }); assert.deepEqual(gone.sent.map((s) => s.body.model), [BRIDGE.big, BRIDGE.small]);
  assert.equal(strictOk({ type: "object", properties: { a: { type: "string" } }, required: [] , additionalProperties: false }), false); assert.equal(toOpenAi({ model: "claude-haiku-5-5", messages: [{ role: "user", content: "x" }] }).model, BRIDGE.small);
});

test("5 · THE APP'S OWN LIVE PAGE IS NOT THE CLIENT'S EXISTING PAGE: the page stays a page of the app the day after it went live (it went up and down seven times in December)", () => {
  const ON = "2026-12-20", q = "Is every Google search using AI now?", at = { on: `${ON}T10:00:00Z`, max: 5 }, base = { hreflang: [], h2: [], facts: [], prices: [], images: [], words: 100 };
  const c = (id, text) => ({ claimId: id, card: null, text, link: "https://src.example/p", readOn: ON, source: "Source", official: true });
  const pagePlan = [{ kind: "topic", title: "AI search SEO", questions: [q], items: [{ part: "topic", question: q, claims: [c("a", "No, not every Google search uses AI; AI Overviews appear only when a summary would help.")] }, { part: "topic", question: "How does AI Mode answer a question?", claims: [c("b", "AI Mode splits one question into smaller ones and runs many searches at the same time.")] }] }];
  const home = { ...base, url: "https://ex.com/", title: "Home", h1: "Home", qa: [] }, site = (more = []) => ({ ok: true, origin: "https://ex.com", readOn: ON, pages: [home, ...more], design: {}, shell: null, robotsTxt: null, sitemapUrls: null });
  const url = seoPages({ site: site(), pagePlan, ...at }).drafts[0].url; assert.equal(url, "https://ex.com/ai-search-seo");
  const live = site([{ ...base, url, title: "AI search SEO", h1: "AI search SEO", qa: [{ q, a: "No." }] }]), records = [{ url, state: "LIVE" }, { url: "https://ex.com/", state: "LIVE", improved: true }, { url: "https://ex.com/old", state: "REMOVED" }];
  assert.deepEqual(seoPages({ site: live, pagePlan, ...at }).drafts, [], "the fault itself: read as the client\x27s page, no draft is made and the mirror takes the live page away");
  assert.deepEqual(seoPages({ site: withoutAppPages(live, records), pagePlan, ...at }).drafts.map((d) => d.url), [url], "the app\x27s own live page keeps its draft");
  assert.deepEqual(withoutAppPages(live, records).pages.map((p) => p.url), ["https://ex.com/"], "a page the app only improved is the client\x27s own and stays");
  assert.equal(withoutAppPages(live, []), live); assert.equal(withoutAppPages(null, records), null);
  const main = readFileSync(new URL("../desktop/main.mjs", import.meta.url), "utf8"); assert.equal(main.split("site: withoutAppPages(site, pread(id, \"published.json\", []))").length - 1, 3, "every place the app makes its pages");
});

test("6 · A LINK TO A PAGE THAT WAS TAKEN DOWN goes: a list entry whole, a word in a sentence stays as a word; other links stay", () => {
  const html = '<ul><li><a href="https://ex.com/gone">Gone page</a></li><li><a href="https://ex.com/here">Here</a></li></ul><p>Read <a href="/gone/">this guide</a> or <a href="https://other.com/gone">theirs</a>.</p>';
  assert.equal(unlinkDead(html, new Set(["gone"]), "https://ex.com"), '<ul><li><a href="https://ex.com/here">Here</a></li></ul><p>Read this guide or <a href="https://other.com/gone">theirs</a>.</p>');
  assert.equal(unlinkDead(html, new Set(), "https://ex.com"), html);
});

test("7 · A LONG ANSWER IS STREAMED and read whole; a line that breaks is tried once more; a half answer is an error, never an article", async () => {
  const req = { method: "POST", headers: { "x-api-key": KEY }, body: JSON.stringify({ model: "claude-opus-5-5", max_tokens: LONG, messages: [{ role: "user", content: "write" }] }) }, url = "https://api.anthropic.com/v1/messages";
  const stream = (events) => new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8" } });
  const sent = []; let answers = [() => { throw new TypeError("fetch failed"); }, () => stream([{ type: "response.output_text.delta", delta: "a wh" }, { type: "response.completed", response: said("a whole answer") }])];
  const b = aiBridge({ fetchImpl: async (u, i) => { sent.push(JSON.parse(i.body)); return answers.shift()(); } }); b.own(KEY);
  const r = await b.fetch(url, req), j = await r.json(); assert.equal(r.status, 200); assert.equal(j.content[0].text, "a whole answer"); assert.equal(j.usage.output_tokens, 200); assert.equal(sent.length, 2); assert.ok(sent.every((x) => x.stream === true));
  answers = [() => stream([{ type: "response.output_text.delta", delta: "a wh" }])]; assert.equal((await b.fetch(url, req)).status, 502, "cut half way");
  answers = [() => { throw new TypeError("x"); }, () => { throw new TypeError("x"); }]; sent.length = 0; await assert.rejects(b.fetch(url, req)); assert.equal(sent.length, 2, "once more, not for ever");
  const stop = AbortSignal.abort(); answers = [() => { throw new Error("aborted"); }]; sent.length = 0; await assert.rejects(b.fetch(url, { ...req, signal: stop })); assert.equal(sent.length, 1, "the app stopped waiting: not sent again");
});
