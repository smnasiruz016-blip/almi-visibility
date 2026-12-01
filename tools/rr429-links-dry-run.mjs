#!/usr/bin/env node
/**
 * 🔴 RR-429 PROOF · the links step's DRY RUN on a COPY of a client's product data, with FREE sources only (no AI, no search-data account):
 * for each product, the week's ideas (each with why it passed the relevance and "suspicious" checks, the exact page and the published
 * contact route), the ideas refused with their reason, the listings checklist with its ready text (each place's address read live), and
 * nothing written anywhere but --out.
 *   node tools/rr429-links-dry-run.mjs --data=<a COPY of the data folder> --products=<product ids, comma between> --out=<report.json>
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { findIdeas, readPage, freshLinks, listingsFor, listingText, kindOf, hostOf, getPage, LINKS } from "../desktop/links-autopilot.mjs";

const arg = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) ?? "").split("=").slice(1).join("=");
const data = arg("data"), products = arg("products").split(",").filter(Boolean), out = arg("out");
if (!data || !products.length || !out) { console.log("--data, --products and --out are needed"); process.exit(1); }
const NETWORK = ["almiworld.com"], offeredByOthers = new Set(); /* as the app: never two e-mails to one site across the client's products */
const report = { on: new Date().toISOString(), tool: "tools/rr429-links-dry-run.mjs", free: true, products: {} };
for (const id of products) {
  const dir = join(data, "products", id), files = {};
  for (const f of readdirSync(dir)) files[f] = readFileSync(join(dir, f), "utf8");
  const st0 = JSON.parse(files["state.json"]), product = { name: st0.product.name, site: st0.product.site, subject: st0.setup?.subject ?? st0.subject ?? null };
  let home = null; try { const sr = JSON.parse(files["site-read.json"] ?? "null"), p = (sr?.pages ?? []).find((x) => hostOf(x.url) === hostOf(product.site) && new URL(x.url).pathname === "/") ?? sr?.pages?.[0]; if (p) home = { url: p.url, title: p.title, description: p.description, h1: p.h1 }; } catch { home = null; }
  if (!home) { const r = await getPage(product.site); const pg = readPage(r.url, r.html ?? ""); home = { url: pg.url, title: pg.title, description: pg.description, h1: pg.h1 }; }
  const t0 = Date.now(), r = await findIdeas({ product, home, files, st: freshLinks(), ownHosts: NETWORK, skip: offeredByOthers });
  for (const i of r.ideas) offeredByOthers.add(i.domain);
  const kind = kindOf(product, home), places = [];
  for (const p of listingsFor(kind)) { const x = await getPage(p.url); places.push({ ...p, live: x.status, text: listingText(product, home, p) }); }
  report.products[id] = { product, home, kind, seconds: Math.round((Date.now() - t0) / 1000), reads: r.reads, ideas: r.ideas, refused: r.refused, listings: places, terms: r.terms };
  console.log(`${id}: ${r.ideas.length} ideas (of at most ${LINKS.perWeek}), ${r.refused.length} refused, ${r.reads} pages read, kind ${kind}; listings live ${places.filter((p) => p.live >= 200 && p.live < 400).length}/${places.length}`);
}
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(`written: ${out}${existsSync(out) ? "" : " (failed)"}`);
