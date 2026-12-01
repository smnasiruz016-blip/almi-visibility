/**
 * 🔴 RR-429 · the LINKS step (autopilot, once a week per product) and its place on the Backlinks screen. The rules are in
 * desktop/links-autopilot.mjs (pure, tested); this file runs them with the app's own reader, AI, search-data buyer and Gmail.
 *   · runs in the client's app AND in the server's runner (the same cycle). Gmail drafts are made ONLY by the client's app (his Google
 *     sign-in never leaves his computer): an idea found by the runner waits as "ready" and the app makes its draft when it next opens.
 *   · money: free sources first; the AI writes the e-mails inside the Monthly AI limit (the cycle's cost line shows it first); DataForSEO
 *     only inside the search-data caps and only when the free sources left room in the week's 10.
 */
import { LINKS, stateOf, expireOld, addIdea, refuseIdea, roomThisWeek, findIdeas, readPage, competitorsOf, kindOf, listingsFor, listingText, linksNumbers, linksLine,
  addMeasure, measureDue, searchDue, emailFaults, ourPageFor, EMAIL_SYSTEM, EMAIL_SCHEMA, hostOf, isoWeek } from "./links-autopilot.mjs";

const FILES = ["research-reads.json", "research-report.json", "research.json", "owner-research-joined.json", "source-links.json", "competitors.json", "seo-backlinks.json"];
const NETWORK = ["almiworld.com"];

export function linksJob({ d, load, keep, getHtml, ask, readyOf, now, linksCheck, linksIdeas, pace: paceMs, fetchImpl = fetch }) {
  const pace = () => paceMs(400); /* one page every 0.4 s or more: never a burst at someone's site */
  const read = (id) => stateOf(d.pread(id, LINKS.file, null)), save = (id, st) => d.pwrite(id, LINKS.file, st);
  const filesOf = (id) => Object.fromEntries(FILES.map((f) => [f, (() => { const x = d.pread(id, f, null); return x == null ? null : JSON.stringify(x); })()]).filter(([, v]) => v));
  /** the product's home page: the saved site read, else read now (free) */
  async function homeOf(id) {
    const p = d.productOf(id), sr = d.pread(id, "site-read.json", null), h = (sr?.pages ?? []).find((x) => hostOf(x.url) === hostOf(p.site) && (() => { try { return new URL(x.url).pathname === "/"; } catch { return false; } })()) ?? sr?.pages?.[0];
    if (h) return { url: h.url, title: h.title ?? "", description: h.description ?? "", h1: h.h1 ?? "" };
    const html = p.site ? await getHtml(p.site) : null; if (!html) return null; const pg = readPage(p.site, html); return { url: p.site, title: pg.title, description: pg.description, h1: pg.h1 };
  }
  const ownPages = (id) => (d.pread(id, "site-read.json", null)?.pages ?? []).filter((x) => x.url && !x.noindex).map((x) => ({ url: x.url, title: x.title ?? "", description: x.description ?? "" }));
  /* the screen is drawn without reading the web: the home page as the step last read it (kept in the links state), else the saved site read */
  const homeSaved = (id, st) => { if (st.home) return st.home; const p = d.productOf(id), sr = d.pread(id, "site-read.json", null), h = (sr?.pages ?? []).find((x) => hostOf(x.url) === hostOf(p.site) && (() => { try { return new URL(x.url).pathname === "/"; } catch { return false; } })()) ?? sr?.pages?.[0]; return h ? { url: h.url, title: h.title ?? "", description: h.description ?? "", h1: h.h1 ?? "" } : null; };
  const kindFor = (id, st = read(id)) => kindOf(d.productOf(id), homeSaved(id, st));

  /** the AI writes one e-mail per idea (batches of 5); each is checked; a refused one stays without an e-mail and says why */
  async function writeEmails(id, st) {
    const want = st.ideas.filter((i) => (i.state === "ready" || i.state === "no-email") && !i.email && !i.emailRefused).slice(0, LINKS.perWeek);
    let wrote = 0, refused = 0, why = null;
    for (let k = 0; k < want.length; k += LINKS.batch) {
      const batch = [];
      for (const i of want.slice(k, k + LINKS.batch)) { const o = ourPageFor(i, ownPages(id)) ?? { url: d.productOf(id).site, title: "", description: "" }; const html = await getHtml(o.url), pg = html ? readPage(o.url, html) : null; batch.push({ i, ours: { url: o.url, title: pg?.title ?? o.title, description: pg?.description ?? o.description, text: String(pg?.text ?? "").slice(0, 2500) } }); }
      const r = await ask("backlinks", { system: EMAIL_SYSTEM, schema: EMAIL_SCHEMA, body: { items: batch.map((b) => ({ domain: b.i.domain, theirPage: { url: b.i.page, title: b.i.title }, whyItFits: b.i.why, ourPage: b.ours })) } });
      if (r.fail) { why = r.fail; break; }
      for (const b of batch) { const e = (r.data.emails ?? []).find((x) => String(x.domain).toLowerCase() === b.i.domain); const f = e ? emailFaults(e, b.ours) : ["your AI wrote none"]; if (f.length) { b.i.emailRefused = f.join("; "); refused++; } else { b.i.email = { subject: e.subject.trim(), body: e.body.trim(), ourPage: b.ours.url }; wrote++; } }
    }
    return { wrote, refused, why };
  }
  /** Gmail DRAFTS (never a send): only in the client's app, only with his "Allow Gmail drafts" */
  async function makeDrafts(id, st) {
    if (!d.gmail?.allowed?.()) return { made: 0, why: d.gmail ? d.gmail.why?.() ?? "Gmail drafts are not allowed yet: press Allow Gmail drafts." : "Drafts are made by your app (not on our server)." };
    let made = 0, why = null;
    for (const i of st.ideas.filter((x) => x.state === "ready" && x.email && x.contact?.email && !x.draft)) {
      /* never two e-mails to one site from the client: another of his products wrote to it (or offered it) first */
      const other = d.otherOffered?.(id); if (other?.has(i.domain)) { i.state = "refused"; i.emailRefused = "another of your products already has this site (never two e-mails to one site)"; continue; }
      const r = await d.gmail.createDraft({ to: i.contact.email, subject: i.email.subject, body: i.email.body }); if (!r.ok) { why = r.why; break; }
      i.draft = { id: r.id, on: new Date(now()).toISOString() }; i.state = "drafted"; d.gmail.note?.(i.domain); made++;
    }
    for (const i of st.ideas.filter((x) => x.state === "drafted" && x.draft && !x.draft.gone).slice(0, 20)) { const e = await d.gmail.exists(i.draft.id); if (e === false) i.draft.gone = new Date(now()).toISOString().slice(0, 10); }
    return { made, why };
  }
  /** a measurement: the Backlinks job's own check (DataForSEO inside the caps, Bing with the client's key, a pasted Search Console export) */
  async function measure(id, st, input = {}) {
    const r = await linksCheck(id, input), c = load(id, "backlinks").check;
    if (r.refused || !c) { st.measureTried = new Date(now()).toISOString(); return { ok: false, why: r.refused ?? "no links data" }; }
    const domains = [...new Set([...(c.fresh ?? []).map((l) => l.domain), ...(c.sc?.fresh ?? [])].filter(Boolean))];
    const m = addMeasure(st, { on: new Date(now()).toISOString(), sites: c.summary?.domains ?? c.sc?.count ?? null, links: c.summary?.backlinks ?? null, domains, source: c.summary ? "DataForSEO" : c.sc ? "Search Console export" : "Bing" });
    return { ok: true, won: m.won.length, fresh: m.fresh.length };
  }

  /** THE STEP · where: "app" | "runner"; force: the client's "now" button (still inside the 10 a week and the never-twice rule) */
  async function step(id, { where = "app", force = false } = {}) {
    const st = read(id), t = now(), said = []; expireOld(st, t);
    if (measureDue(st, t) && !(st.measureTried && t - Date.parse(st.measureTried) < 864e5)) { const m = await measure(id, st); said.push(m.ok ? `links measured (${m.fresh} new linking site${m.fresh === 1 ? "" : "s"}, ${m.won} from your e-mails or listings)` : `links not measured: ${m.why}`); }
    if (force || searchDue(st, t)) {
      const product = d.productOf(id), home = await homeOf(id), files = filesOf(id);
      if (home) st.home = home; /* the screen's listing text and the product's kind, without reading the web again */
      if (!home) said.push("ideas not searched: your site's home page did not open");
      else {
        const free = await findIdeas({ product, home, files, st, now: t, fetchImpl, pace, ownHosts: NETWORK, skip: d.otherOffered?.(id) ?? new Set() });
        for (const i of free.ideas) addIdea(st, i, t);
        let paid = null;
        /* DataForSEO only inside the caps, only when the free sources left room, only for sites they did not give */
        const comp = competitorsOf(files);
        if (roomThisWeek(st, t) > 0 && comp.length && linksIdeas) {
          const r = await linksIdeas(id, { competitors: comp.slice(0, 5).join(",") });
          if (!r.refused) { const rows = load(id, "backlinks").ideas?.rows ?? [], spam = new Map(rows.map((x) => [x.domain, x.spam])); paid = await findIdeas({ product, home, files: {}, st, now: t, fetchImpl, pace, ownHosts: NETWORK, skip: d.otherOffered?.(id) ?? new Set(), spamOf: (h) => spam.get(h) ?? null, extraSeeds: rows.map((x) => ({ url: `https://${x.domain}/`, source: "links to your competitors (DataForSEO, inside your caps)" })) }); for (const i of paid.ideas) addIdea(st, i, t); }
          else paid = { refusedWhy: r.refused };
        }
        const refusedNow = [...free.refused, ...(paid?.refused ?? [])].map((x) => ({ ...x, on: new Date(t).toISOString().slice(0, 10) }));
        st.refused = [...refusedNow, ...st.refused].slice(0, 80);
        st.runs.push({ on: new Date(t).toISOString(), week: isoWeek(t), found: free.ideas.length + (paid?.ideas?.length ?? 0), freeFound: free.ideas.length, paidFound: paid?.ideas?.length ?? 0, refused: refusedNow.length, reads: free.reads + (paid?.reads ?? 0), where });
        st.runs = st.runs.slice(-40);
      }
    }
    const e = await writeEmails(id, st); if (e.why) said.push(`e-mails not written: ${e.why}`);
    const g = where === "runner" ? { made: 0, why: null } : await makeDrafts(id, st); if (g.why && st.ideas.some((i) => i.state === "ready" && i.email && i.contact?.email && !i.draft)) said.push(g.why);
    save(id, st);
    const n = linksNumbers(st, { listings: listingsFor(kindFor(id, st)).length, now: t }), next = st.runs.at(-1) ? new Date(Date.parse(st.runs.at(-1).on) + LINKS.everyDays * 864e5).toISOString().slice(0, 10) : null;
    return { ok: true, line: `${linksLine(n)}${said.length ? ` ${said.join("; ")}.` : ""}${next ? ` Next search: ${next}.` : ""}`, data: n };
  }
  /** the cycle's cost line: the AI e-mails of a due week (the rest is free, or inside the search-data caps) */
  function estimate(id) { const st = read(id), t = now(); if (!searchDue(st, t)) return []; const n = roomThisWeek(st, t); return n ? [{ name: `links: up to ${n} outreach e-mails written by your AI (the sites are found free)`, usd: Math.round(n * LINKS.emailUsd * 100) / 100, divisible: true, unitUsd: LINKS.emailUsd, units: n }] : []; }

  /** the Backlinks screen's new sections (the same numbers as the step's line) */
  function sections(id) {
    const st = read(id), kind = kindFor(id, st), home = homeSaved(id, st), product = d.productOf(id), places = listingsFor(kind), n = linksNumbers(st, { listings: places.length, now: now() }), out = [];
    out.push({ title: "Links autopilot", read: "Once a week autopilot finds up to 10 real sites where a page of yours helps their readers, with the contact the site publishes, and your AI writes one short honest e-mail for each. They go to your Gmail as DRAFTS: you read, change and send them yourself. Nothing is ever sent, posted, submitted or bought by the app.",
      lines: [{ ok: null, line: linksLine(n) }, { ok: d.gmail?.allowed?.() ? true : null, line: d.gmail?.allowed?.() ? "Gmail drafts: allowed ✓ (the app can make drafts; it cannot send)." : "Gmail drafts: not allowed yet — press \"Allow Gmail drafts\" (one Google consent; the app asks only to make drafts and never sends). Until then, copy each e-mail below." }] });
    const shown = st.ideas.filter((i) => i.state !== "expired").slice(-30).reverse();
    if (shown.length) out.push({ title: "Link ideas", read: "Each site passed the relevance check (it is about your field) and the suspicious-site checks. Read the page first: a link must help its readers.",
      table: { cols: ["Site", "The page where a link fits", "Why it fits", "Contact (published on the site)", "State"], rows: shown.map((i) => [i.domain, i.page, i.why, i.contact?.email ?? i.contact?.page ?? "", i.state === "drafted" ? (i.draft?.gone ? "draft sent or deleted" : "in your Gmail drafts") : i.state === "ready" ? (i.email ? "e-mail ready" : "e-mail not written yet") : i.state === "no-email" ? "contact page only: copy the e-mail" : i.state]) },
      ready: shown.filter((i) => i.email && i.state !== "drafted").map((i) => ({ ...readyOf(`To ${i.contact?.email ?? `the contact page ${i.contact?.page}`}`, `Subject: ${i.email.subject}\n\n${i.email.body}`, "your AI, from your own page"), ...(i.contact?.email ? { mailto: `mailto:${i.contact.email}?subject=${encodeURIComponent(i.email.subject)}&body=${encodeURIComponent(i.email.body)}` } : { open: i.contact?.page }) })),
      note: st.ideas.some((i) => i.emailRefused) ? `E-mails refused by our checks: ${st.ideas.filter((i) => i.emailRefused).map((i) => `${i.domain} (${i.emailRefused})`).join(" · ")}` : null });
    if (st.refused.length) out.push({ title: "Sites refused (and why)", lines: st.refused.slice(0, 15).map((r) => ({ ok: false, line: `${r.domain}: ${r.why}` })) });
    out.push({ title: `Listings: places you add ${product.name} to yourself`, read: "Tick each one when you have added it. The text is quoted from your own home page; check it before you paste it.",
      ticks: places.map((p) => ({ key: p.key, label: `${p.name} — ${p.free}; links: ${p.follow}${p.note ? `. ${p.note}` : ""}`, href: p.url, done: Boolean(st.listings[p.key]?.done) })),
      ready: places.map((p) => { const x = listingText(product, home, p); return readyOf(`${p.name}`, `Name: ${x.name}\nWebsite: ${x.website}\nOne line: ${x.oneLine}\nShort description: ${x.short}\nCategory: ${x.category}`, `your home page (${x.from})`); }) });
    if (st.measures.length) out.push({ title: "Results (measured every 2 weeks)", table: { cols: ["On", "Linking sites", "Links", "New linking sites", "Won from"], rows: st.measures.slice(-12).reverse().map((m) => [m.on.slice(0, 10), m.sites ?? "–", m.links ?? "–", (m.fresh ?? []).length, (m.won ?? []).map((w) => `${w.domain} ← ${w.from}`).join("; ") || "–"]) } });
    return out;
  }
  async function tick(id, input) { const st = read(id), p = listingsFor(kindFor(id, st)).find((x) => x.key === input.key); if (!p) return { refused: "That place is not on the list." }; st.listings[p.key] = { done: input.done === true || input.done === "true", on: new Date(now()).toISOString().slice(0, 10), host: hostOf(p.url) }; save(id, st); return { ok: true, line: `${p.name}: ${st.listings[p.key].done ? "done ✓" : "not done"}.` }; }
  async function refuse(id, input) { const st = read(id); if (!refuseIdea(st, String(input.domain ?? "").toLowerCase(), now())) return { refused: "That site is not on the list." }; save(id, st); return { ok: true, line: `${input.domain}: refused; it is never offered again.` }; }
  async function drafts(id) { const st = read(id), g = await makeDrafts(id, st); save(id, st); return g.made ? { ok: true, line: `${g.made} draft${g.made === 1 ? "" : "s"} put in your Gmail. Nothing was sent: open Gmail → Drafts, read each one, and send it yourself.` } : { refused: g.why ?? "No e-mail is waiting for a draft (an idea needs a published e-mail address and a written e-mail)." }; }
  /** after the client's own "Check my links": the measurement joins the results */
  async function afterCheck(id) { const st = read(id), c = load(id, "backlinks").check; if (!c) return; addMeasure(st, { on: new Date(now()).toISOString(), sites: c.summary?.domains ?? c.sc?.count ?? null, links: c.summary?.backlinks ?? null, domains: [...new Set([...(c.fresh ?? []).map((l) => l.domain), ...(c.sc?.fresh ?? [])].filter(Boolean))], source: c.summary ? "DataForSEO" : c.sc ? "Search Console export" : "Bing" }); save(id, st); }
  return { step, estimate, sections, tick, refuse, drafts, afterCheck, numbers: (id) => { const st = read(id); return linksNumbers(st, { listings: listingsFor(kindFor(id, st)).length, now: now() }); } };
}
