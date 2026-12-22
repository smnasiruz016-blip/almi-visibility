/**
 * RR-499 (owner, 22 Dec 2026: "if it only shows a number, that is an AlmiVisibility defect: every low score lists its causes and fixes"). Found on a real
 * site that opens, whose robots.txt says Disallow: / — the app said "could not be opened, fix the address"; and on a domain seller's parking page, scored
 * 14/100 with advice about titles. The sites here are stand-ins on this computer; the screen tests run the real app and draw its real Home.
 */
import test from "node:test"; import assert from "node:assert/strict"; import { createServer } from "node:http"; import { spawn } from "node:child_process"; import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { fileURLToPath } from "node:url";
import * as R from "../desktop/site-read.mjs"; import { scoreCard } from "../desktop/product-check.mjs"; import { websiteItems } from "../desktop/action-plan.mjs"; import { youtubeScore } from "../desktop/youtube-plan.mjs"; import { screen } from "./support/ui-screen.mjs";

const page = (head, body) => `<!doctype html><html lang="en"><head>${head}</head><body>${body}</body></html>`;
const good = (title, extra = "") => page(`<title>${title}</title><meta name="description" content="${title}: what this page gives you, in one plain line for a reader."><meta name="viewport" content="width=device-width"><link rel="canonical" href="https://shop.example/">${extra}`, `<h1>${title}</h1><p>We bake bread every day in our own oven.</p><a href="/two">Two</a>`);
const NOINDEX = '<meta name="robots" content="noindex, nofollow">';
const KINDS = {
  blocked: { robots: "User-Agent: *\nDisallow: /\n", pages: { "/": good("Bread from our own oven"), "/two": good("Our second bread page") } },
  hidden: { robots: "User-agent: *\nAllow: /\n", pages: { "/": good("Bread from our own oven", NOINDEX), "/two": good("Our second bread page", NOINDEX) } },
  parked: { robots: "User-agent: *\nAllow: /\n", pages: { "/": '<!DOCTYPE html><html><head><script>window.onload=function(){window.location.href="/lander"}</script></head></html>', "/lander": page('<script>window.LANDER_SYSTEM="PW"</script><script src="https://img1.wsimg.com/parking-lander/static/js/main.js"></script>', '<div id="root"></div>') } },
  low: { robots: "User-agent: *\nAllow: /\n", pages: { "/": "<!doctype html><html><head><title>Bread</title></head><body><h1>One</h1><h1>Two</h1><p>We bake bread.</p></body></html>" } },
};
const serve = async (k) => { const s = createServer((q, r) => { const p = new URL(q.url, "http://x").pathname, base = `http://127.0.0.1:${s.address().port}`, x = KINDS[k]; if (p === "/robots.txt") { r.setHeader("content-type", "text/plain"); return r.end(`${x.robots}Sitemap: ${base}/sitemap.xml\n`); } if (p === "/sitemap.xml") { r.setHeader("content-type", "application/xml"); return r.end(`<urlset>${Object.keys(x.pages).map((u) => `<url><loc>${base}${u}</loc></url>`).join("")}</urlset>`); } r.statusCode = x.pages[p] ? 200 : 404; r.setHeader("content-type", "text/html"); r.end(x.pages[p] ?? "gone"); }); await new Promise((r) => s.listen(0, "127.0.0.1", r)); return { base: `http://127.0.0.1:${s.address().port}`, close: () => s.close() }; };
const cardOf = async (k) => { const s = await serve(k); try { const site = await R.readSite({ url: `${s.base}/`, allowLocal: true, paceMs: 0, sleep: async () => {} }); return { site, card: scoreCard({ site, on: "2026-12-22T10:00:00.000Z" }), base: s.base }; } finally { s.close(); } };

test("a site its robots.txt closes is named as that: the rule, that Google is told the same, the lines to paste; never 'could not be opened', never 'fix the address'", async () => {
  const { card, base } = await cardOf("blocked"), f = card.fixFirst[0], all = JSON.stringify(card);
  assert.equal(card.score, null); assert.equal(f.id, "site-blocked"); assert.match(f.line, /"Disallow: \/": Google is told not to read your site, although your sitemap lists your pages/);
  assert.equal(f.paste, `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml`); assert.match(f.how, /on purpose until launch, change nothing yet/); assert.equal(f.action, null);
  assert.doesNotMatch(all, /could not be opened|correct the address/);
});
test("a rule only against other readers is not said about Google", async () => {
  const card = scoreCard({ site: { ok: false, why: "x", cause: { kind: "robots", rule: "Disallow: /", origin: "https://a.example", search: false } }, on: "2026-12-22" });
  assert.match(card.fixFirst[0].line, /Google may read your site/); assert.equal(card.fixFirst[0].paste, "User-agent: AlmiVisibility\nAllow: /");
});
test("a domain seller's parking page gets no score and is named; a page that only writes about parking is a website", async () => {
  const { card } = await cardOf("parked"); assert.deepEqual([card.score, card.fixFirst[0].id, card.word], [null, "site-parked", "Not a website yet"]); assert.match(card.fixFirst[0].how, /put that address in Settings/);
  assert.equal(R.isParked(page("<title>Domain parking</title>", "<p>sedoparking.com and LANDER_SYSTEM explained</p>")), false); assert.equal(R.isParked(KINDS.parked.pages["/lander"]), true);
});
test("a home page hidden from search is the FIRST thing to fix, in the card and in the plan, and the word is never 'Good'", async () => {
  const { site, card } = await cardOf("hidden"); assert.equal(card.word, "Hidden from search"); assert.equal(card.fixFirst[0].id, "hidden-home"); assert.match(card.fixFirst[0].line, /home page and 1 other page tell search engines not to show them/);
  assert.equal(card.areas.find((a) => a.area === "Technical").items[0].id, "hidden-home");
  const plan = websiteItems({ card, site }).sort((a, b) => b.effect - a.effect); assert.equal(plan[0].id, "hidden-home"); assert.ok(!plan.some((x) => x.id === "noindex"), "said twice");
});
test("every cause of a low score has its measured value, its points and its fix, and the points add up to what is missing", async () => {
  const { card } = await cardOf("low"), xs = card.fixFirst.filter((f) => f.lost > 0); assert.ok(card.score < 50 && xs.length >= 5);
  for (const f of xs) { assert.ok(f.how?.length > 20, `${f.id}: no fix`); assert.ok(f.measured.length && f.measured.every((m) => m.value && m.url), `${f.id}: no measured value`); }
  assert.equal(card.fixFirst.find((f) => f.id === "title").measured[0].value, "the title is 5 characters (10–70 expected)"); assert.equal(card.fixFirst.find((f) => f.id === "one-h1").measured[0].value, "2 main headings (H1)");
  assert.ok(Math.abs(xs.reduce((n, f) => n + f.lost, 0) - (100 - card.score)) <= 1, "the points do not add up");
  for (const t of card.areas.find((a) => a.area === "AI-answer readiness").ticks.filter((t) => t.tick === false)) assert.ok(t.how, `no fix: ${t.line}`);
  const yt = youtubeScore([{ videoId: "a", title: "x".repeat(140), description: "", views: 1, publishedAt: "2026-01-01", seconds: 900 }]); assert.ok(yt.score < 100); for (const c of yt.checks) assert.ok(c.how, `YouTube ${c.id}: no fix`);
});

/* the real app, its real Home */
async function app() {
  const data = mkdtempSync(join(tmpdir(), "rr499-")); const kp = generateKeyPairSync("ed25519"); writeFileSync(join(data, "licence-public.pem"), kp.publicKey.export({ type: "spki", format: "pem" })); const { makeOwnerLicence } = await import("../services/licence/service.mjs");
  writeFileSync(join(data, "config.json"), JSON.stringify({ testSecretsInMemory: true, testAllowLocalSites: true, testNoRender: true, keysDir: data, downloadsDir: join(data, "downloads"), owner: makeOwnerLicence({ privateKeyPem: kp.privateKey.export({ type: "pkcs8", format: "pem" }), now: Date.now() }), licenceUrl: "http://127.0.0.1:9/", updateChannelUrl: "http://127.0.0.1:9/" }));
  const p = spawn(process.execPath, [fileURLToPath(new URL("../desktop/main.mjs", import.meta.url)), `--data=${data}`, "--no-open"], { stdio: "ignore", windowsHide: true });
  for (let i = 0; i < 200 && !existsSync(join(data, "run.json")); i++) await new Promise((r) => setTimeout(r, 100));
  const url = `http://127.0.0.1:${JSON.parse(readFileSync(join(data, "run.json"), "utf8")).port}`, j = async (r) => (await r).json();
  return { url, get: (u) => j(fetch(url + u)), post: (u, b) => j(fetch(url + u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })), close: async () => { const gone = new Promise((r) => p.once("exit", r)); p.kill(); await gone; try { rmSync(data, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the next clean-up of the temp folder takes it */ } } };
}
test("ON THE SCREEN: Home shows the cause and its fix for a closed site, a parked address, a hidden site and a low score", async () => {
  const shown = {};
  await Promise.all(Object.keys(KINDS).map(async (k) => { // one product per website, and every stand-in is 127.0.0.1: each has its own app
      const s = await serve(k), a = await app();
      try {
        const made = await a.post("/api/products", { name: `Bread ${k}`, site: s.base, goal: { grow: "website", hasWebsite: true }, saveAnyway: true }); assert.ok(made.product, `${k}: ${JSON.stringify(made)}`); const id = made.product.id;
        let o; for (let i = 0; i < 150; i++) { o = await a.get(`/api/products/${id}/overview`); if (!o.checking && o.card) break; await new Promise((r) => setTimeout(r, 150)); }
        const ui = await screen(a.url); ui.api.set(id, await ui.api.get(`/api/products/${id}/state`)); ui.el("#ov"); await ui.api.overview(); shown[k] = ui.el("#ov").innerHTML;
      } finally { s.close(); await a.close(); }
  }));
  assert.match(shown.blocked, /data-cause="site-blocked"/); assert.match(shown.blocked, /Your website tells search engines to stay out\./); assert.match(shown.blocked, /<pre class="paste">User-agent: \*\nAllow: \//); assert.match(shown.blocked, /id="chkagain"/); assert.doesNotMatch(shown.blocked, /could not be opened|Fix the address/);
  assert.match(shown.parked, /This address is a parking page, not your website\./); assert.match(shown.parked, /Fix the address in Settings/); assert.doesNotMatch(shown.parked, /out of 100/);
  assert.match(shown.hidden, /id="whyscore" open/); assert.match(shown.hidden, /data-cause="hidden-home"/);
  assert.match(shown.low, /<b>Why \d+ and not 100<\/b>/); assert.match(shown.low, /−[\d.]+ points: 1 page has a missing, too short or too long title\.<\/b> <span class="found">Found: http[^<]*the title is 5 characters/); assert.match(shown.low, /<b>Fix:<\/b> Give every page its own title/);
});
