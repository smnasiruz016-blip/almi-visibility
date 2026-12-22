/**
 * RR-498 · the website's Lighthouse gate, mobile and desktop. This repository installs nothing, so Lighthouse is given by folder:
 *   node site/owner-lighthouse-gate.mjs --base=<address> --lighthouse=<a folder where `npm i lighthouse chrome-launcher` was run> [--runs=3] [--pages=/,/pricing] [--forms=mobile,desktop]
 * It reads pages only, in its own headless Chrome with its own profile. Each number is the MEDIAN of the runs. Exit 0: every floor held; 1: a floor missed (named); 2: it could not measure.
 * Accessibility, SEO, best practices, layout shift and weight do not depend on how busy the computer is; performance and blocking time do: measure on a quiet computer.
 */
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { join, resolve } from "node:path";
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
export const FLOORS = { mobile: { perf: 90, a11y: 100, bp: 100, seo: 100, lcp: 2500, tbt: 300, cls: 0.05 }, desktop: { perf: 95, a11y: 100, bp: 100, seo: 100, lcp: 1200, tbt: 150, cls: 0.05 } };
export const KB = { "/": 80, "/download": 32, "/pricing": 32 };
/** what a page missed: [] when every floor held */
export function misses(m) {
  const f = FLOORS[m.form], out = [];
  for (const k of ["perf", "a11y", "bp", "seo"]) if (!(m[k] >= f[k])) out.push(`${k} ${m[k]}, at least ${f[k]}`);
  for (const k of ["lcp", "tbt", "cls"]) if (!(m[k] <= f[k])) out.push(`${k} ${m[k]}, at most ${f[k]}`);
  if (KB[m.page] !== undefined && !(m.kb <= KB[m.page])) out.push(`${m.kb} KB, at most ${KB[m.page]}`);
  return out;
}
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
async function main() {
  const base = arg("base"), where = arg("lighthouse"), runs = Number(arg("runs", "3")); if (!base || !where) { console.log("give --base and --lighthouse"); return 2; }
  const need = createRequire(join(resolve(where), "x.js")), load = async (n) => import(pathToFileURL(need.resolve(n)).href);
  const { default: lighthouse, desktopConfig } = await load("lighthouse"), launcher = await load("chrome-launcher"), chrome = await launcher.launch({ chromeFlags: ["--headless=new", "--no-first-run", "--disable-extensions"] });
  let bad = 0;
  try {
    for (const page of arg("pages", "/,/download,/pricing").split(",")) for (const form of arg("forms", "mobile,desktop").split(",")) {
      const got = [], faults = new Set();
      for (let i = 0; i < runs; i++) {
        const { lhr } = await lighthouse(base + page, { port: chrome.port, output: "json", logLevel: "error" }, form === "desktop" ? desktopConfig : undefined), a = lhr.audits, c = (k) => Math.round(lhr.categories[k].score * 100);
        got.push({ perf: c("performance"), a11y: c("accessibility"), bp: c("best-practices"), seo: c("seo"), lcp: Math.round(a["largest-contentful-paint"].numericValue), tbt: Math.round(a["total-blocking-time"].numericValue), cls: +a["cumulative-layout-shift"].numericValue.toFixed(3), kb: Math.round((a["network-requests"].details.items.reduce((n, x) => n + (x.transferSize ?? 0), 0)) / 1024) });
        for (const k of ["accessibility", "seo", "best-practices"]) for (const r of lhr.categories[k].auditRefs) if (a[r.id].score === 0) faults.add(`${r.id}: ${(a[r.id].details?.items ?? []).slice(0, 4).map((x) => x.node?.snippet?.slice(0, 120) ?? x.description ?? "").join(" ; ")}`);
      }
      const m = { page, form, ...Object.fromEntries(Object.keys(got[0]).map((k) => [k, median(got.map((g) => g[k]))])) }, no = misses(m); if (no.length) bad++;
      console.log(`${no.length ? "RED  " : "GREEN"} ${JSON.stringify({ ...m, allPerf: got.map((g) => g.perf) })}${no.length ? `\n      ${no.join(" · ")}` : ""}${[...faults].map((x) => `\n      ${x}`).join("")}`);
    }
  } finally { try { await chrome.kill(); } catch { /* its own profile folder may still be held; nothing is lost */ } }
  console.log(bad ? `${bad} page(s) missed a floor` : "every floor held"); return bad ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main().catch((e) => { console.log("could not measure:", String(e?.message ?? e).slice(0, 200)); return 2; });
