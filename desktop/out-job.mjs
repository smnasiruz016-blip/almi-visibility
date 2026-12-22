/**
 * RR-496 · THE CONNECTIONS OUT, ON THE SCREENS THEY BELONG TO (desktop/out-api.mjs does the calls).
 *   social     post now or at a time (SOC-01, INT-04), the inbox and its answers (SOC-12), Pinterest's own trends (SOC-07), the link page on your site (SOC-10)
 *   local      the Business Profile: locations, reviews and numbers (LOC-03, INT-07), a post (LOC-04), "make Google match" (LOC-06), review requests sent (LOC-08)
 *   aso        App Store Connect sales and Google Play installs (ASO-08); Apple's own search-term figures (ASO-01)
 *   site       redirects put on WordPress (WEB-18)
 *   backlinks  the outreach e-mails sent from your Gmail (BL-07)
 * Nothing goes out without the client's own press. A post with a time is the client's approval for that one post at that time; the app sends it
 * when the time has come (due), at most LIMITS.perRun a run, and stops at the first "too many requests".
 */
import { LIMITS, NETWORKS, postProblem, profileDiff, PROVIDERS } from "./out-api.mjs";
import { linkPage } from "./social-job.mjs";
import { landingOf } from "./search-more.mjs";
/* the posting plan's own network names (social-job planOf) → the app's */
export const PLAN_NET = Object.freeze({ linkedin: "linkedin", x: "x", twitter: "x", facebook: "facebook", instagram: "instagram", pinterest: "pinterest", "google business profile": "gbp", gbp: "gbp" });

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const NET_NAME = Object.freeze({ linkedin: "LinkedIn", x: "X", facebook: "Facebook Page", instagram: "Instagram", pinterest: "Pinterest", gbp: "Google Business Profile" });
export const OWNER_LINE = (what) => `Built and tested against a stand-in with the network's own limits; it runs for real once you connect ${what} (Settings → Connections).`;
export const listOf = (s) => String(s ?? "").split(/[\n,;]/).map(clean).filter(Boolean);
export function queueAdd(queue, item, nowMs) { const at = item.at ? Date.parse(item.at) : null; if (item.at && !Number.isFinite(at)) return { refused: "That time is not a date and time (like 2027-01-05 09:30)." }; if (at && at < nowMs - 60000) return { refused: "That time has passed." }; const no = postProblem(item.network, item); if (no) return { refused: no }; const q = [...queue, { key: `${item.network}-${nowMs}-${queue.length}`, ...item, at: at ? new Date(at).toISOString() : new Date(nowMs).toISOString(), state: "waiting", approved: true }]; return { queue: q.slice(-500) }; }
/** the posts whose time has come, in time order, at most `max` */
export const dueOf = (queue, nowMs, max = LIMITS.perRun) => queue.filter((q) => q.state === "waiting" && q.approved === true && Date.parse(q.at) <= nowMs).sort((a, b) => (a.at < b.at ? -1 : 1)).slice(0, max);

export function outJob({ d, load, keep, today, now }) {
  const out = () => d.out ?? null;
  const st = (id) => load(id, "out");
  const put = (id, part) => keep(id, "out", { ...st(id), ...part });
  const none = { refused: "The connections are not available in this copy." };

  /* ── social ── */
  async function post(id, input) {
    const o = out(); if (!o) return none;
    const network = clean(input.network).toLowerCase(), item = { network, text: String(input.text ?? "").trim(), title: clean(input.title), image: clean(input.image), link: clean(input.link), board: clean(input.board), page: clean(input.page) || null, at: clean(input.at) || null };
    if (item.at) { const x = queueAdd(st(id).queue ?? [], item, now()); if (x.refused) return x; put(id, { queue: x.queue }); return { ok: true, line: `Planned for ${new Date(Date.parse(item.at)).toISOString().slice(0, 16).replace("T", " ")} UTC on ${NET_NAME[network] ?? network}. It goes out by itself when the time comes, while the app is open.` }; }
    const r = await o.post(network, item); const sent = { ...item, key: `${network}-${now()}`, at: new Date(now()).toISOString(), state: r.ok ? "sent" : "failed", approved: true, id: r.id ?? null, url: r.url ?? null, why: r.ok ? null : r.why };
    put(id, { queue: [...(st(id).queue ?? []), sent].slice(-500) });
    return r.ok ? { ok: true, line: `Posted on ${NET_NAME[network]}${r.url ? `: ${r.url}` : ""}.` } : { refused: r.why };
  }
  /** the posts whose time has come (called by the app's own round; also a button) */
  async function due(id) {
    const o = out(); if (!o) return none; const q = [...(st(id).queue ?? [])], list = dueOf(q, now()); let sent = 0, failed = 0, stop = null;
    /* the plan made from the client's own file (social-job): an APPROVED row whose day and time have come is sent too, and marked with its address */
    const sx = load(id, "social"), t = new Date(now()), hm = `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`, day = today(); /* the plan's times are the client's own clock, as social-job reads them */
    const planned = (sx.plan ?? []).filter((p) => p.state === "approved" && PLAN_NET[String(p.net ?? "").toLowerCase()] && (p.date < day || (p.date === day && String(p.time ?? "00:00") <= hm))).slice(0, LIMITS.perRun);
    for (const p of planned) { const r = await o.post(PLAN_NET[String(p.net).toLowerCase()], { text: p.text, link: p.link || "" }); if (r.rate) { stop = r.why; break; } Object.assign(p, r.ok ? { state: "posted by the app", postedOn: day, url: r.url ?? null } : { state: "refused by the network", why: r.why }); r.ok ? sent++ : failed++; }
    if (planned.length) keep(id, "social", sx);
    for (const item of stop ? [] : list) { const r = await o.post(item.network, item); const i = q.findIndex((x) => x.key === item.key); if (r.rate) { stop = r.why; break; } q[i] = { ...q[i], state: r.ok ? "sent" : "failed", id: r.id ?? null, url: r.url ?? null, why: r.ok ? null : r.why, sentOn: new Date(now()).toISOString() }; r.ok ? sent++ : failed++; }
    put(id, { queue: q }); return { ok: true, line: list.length || planned.length ? `${sent} posts sent, ${failed} refused${stop ? `; stopped: ${stop}` : ""}.` : "No planned post is due." };
  }
  async function inbox(id, input) {
    const o = out(); if (!o) return none; const r = await o.inbox({ youtubeChannel: clean(input.channel) || d.channelOf?.(id) || null });
    put(id, { inbox: { on: today(), items: r.items, said: r.said } }); return r.items.length || r.ok ? { ok: true, line: `${r.items.length} comments wait for an answer.${r.said.length ? ` ${r.said.join(" ")}` : ""}` } : { refused: r.said.join(" ") };
  }
  async function answer(id, input) {
    const o = out(); if (!o) return none; const x = st(id).inbox ?? { items: [] }, item = x.items.find((i) => i.id === clean(input.comment)); if (!item) return { refused: "Pick a comment from the inbox (its number in the first column)." };
    const r = await o.reply(item.network, item.id, input.answer); if (!r.ok) return { refused: r.why };
    put(id, { inbox: { ...x, items: x.items.map((i) => (i.id === item.id ? { ...i, answered: today() } : i)) } }); return { ok: true, line: `Answered on ${item.network}.` };
  }
  async function trends(id, input) {
    const o = out(); if (!o) return none; const r = await o.pinTrends({ region: clean(input.region) || "US", kind: clean(input.kind) || "growing", interests: listOf(input.interests) });
    if (!r.ok) return { refused: r.why }; put(id, { trends: { on: today(), ...r } }); return { ok: true, line: `${r.rows.length} words trending on Pinterest (${r.region}, ${r.kind}), from Pinterest's own API.` };
  }
  /* SOC-10: the link page put on the client's own site through the site connection the app already publishes with */
  async function host(id) {
    const s = load(id, "social"); if (!s.links?.list?.length) return { refused: "Press Make my link page first." }; const p = d.productOf(id) ?? {}, html = linkPage({ name: p.name ?? "", about: s.links.about ?? "", links: s.links.list, colour: d.colourOf?.(id) ?? undefined });
    if (!d.publishFile) return none; const r = await d.publishFile(id, { path: "links.html", html, title: "Links" }); if (!r.ok) return { refused: r.why };
    keep(id, "social", { ...s, links: { ...s.links, hosted: { on: today(), url: r.url } } }); return { ok: true, line: `Your link page is on your site: ${r.url}. Put this address in your profiles.` };
  }
  const social = {
    press: { send: post, senddue: due, inboxall: inbox, answer, pintrends: trends, host },
    sections(id) {
      const x = st(id), s = [], q = x.queue ?? [], c = out()?.status() ?? {};
      s.push({ title: "Connections for posting and answering", read: "Each network is connected by you, on its own sign-in page; nothing is posted until you press Post or plan a time.", table: { cols: ["Network", "State"], rows: ["linkedin", "x", "meta", "pinterest", "google"].map((p) => [PROVIDERS[p].name, c[p]?.connected ? "connected ✓" : c[p]?.clientSet ? "not connected: press Connect" : "AlmiWorld's app for it is not set in this copy yet"]) } });
      if (q.length) s.push({ title: `Your posts: ${q.filter((i) => i.state === "waiting").length} planned, ${q.filter((i) => i.state === "sent").length} sent`, read: "A planned post goes out by itself when its time has come, while the app is open. A refused post keeps the network's own reason.", table: { cols: ["When (UTC)", "Network", "Text", "State", "Address or reason"], rows: [...q].reverse().slice(0, 50).map((i) => [String(i.at).slice(0, 16).replace("T", " "), NET_NAME[i.network] ?? i.network, clean(i.title ? `${i.title}: ${i.text}` : i.text).slice(0, 120), i.state, i.url ?? i.why ?? "–"]) } });
      if (x.inbox) s.push({ title: `${x.inbox.items.length} comments wait for an answer`, read: `Read ${x.inbox.on} from YouTube, your Facebook Page and Instagram, through their own APIs.${x.inbox.said.length ? ` ${x.inbox.said.join(" ")}` : ""}`, table: { cols: ["Comment", "Network", "Who", "Text", "Where", "Answered"], rows: x.inbox.items.slice(0, 50).map((i) => [i.id, i.network, i.who ?? "–", i.text.slice(0, 200), i.where ?? "–", i.answered ?? "–"]) } });
      if (x.trends) s.push({ title: `Trending on Pinterest: ${x.trends.rows.length} words (${x.trends.region}, ${x.trends.kind})`, read: `From Pinterest's own trends API, read ${x.trends.on}. Growth is Pinterest's own figure, in per cent.`, table: { cols: ["Word", "Week", "Month", "Year"], rows: x.trends.rows.map((r) => [r.keyword, r.week ?? "–", r.month ?? "–", r.year ?? "–"]) } });
      return s;
    },
    fields: () => [{ name: "network", label: `Post on (${NETWORKS.join(", ")})`, value: "" }, { name: "text", label: "The post's text", value: "", kind: "area" }, { name: "title", label: "Pin title (Pinterest)", value: "" }, { name: "image", label: "Picture address (https; Instagram and Pinterest need one)", value: "" }, { name: "link", label: "Link (optional)", value: "" }, { name: "board", label: "Pinterest board id", value: "" }, { name: "at", label: "Time to post (empty = now; like 2027-01-05 09:30)", value: "" }, { name: "comment", label: "Comment to answer (from the inbox)", value: "" }, { name: "answer", label: "Your answer", value: "", kind: "area" }, { name: "region", label: "Pinterest region (US, GB+IE, DE…)", value: "US" }, { name: "kind", label: "Trend kind (growing, monthly, yearly, seasonal)", value: "growing" }],
    buttons: [{ press: "send", label: "Post (or plan it)", cost: "Free" }, { press: "senddue", label: "Send approved posts now due", cost: "Free" }, { press: "inboxall", label: "Read all my comments (YouTube, Facebook, Instagram)", cost: "Free" }, { press: "answer", label: "Send my answer", cost: "Free" }, { press: "pintrends", label: "Pinterest's own trends", cost: "Free" }, { press: "host", label: "Put my link page on my site", cost: "Free" }],
  };

  /* ── local ── */
  async function gbp(id) {
    const o = out(); if (!o) return none; const l = await o.gbpLocations(); if (!l.ok) return { refused: l.why };
    if (!l.locations.length) return { refused: "Your Google account manages no Business Profile." };
    const p = load(id, "local").profile ?? {}, want = { name: p.name, phone: p.phone, site: p.site ?? d.productOf(id)?.site, address: p.address };
    const loc = l.locations.find((x) => clean(x.title).toLowerCase() === clean(p.name).toLowerCase()) ?? l.locations[0];
    const rv = await o.gbpReviews(loc.path), to = today(), from = new Date(Date.parse(to) - 30 * 864e5).toISOString().slice(0, 10), nums = await o.gbpNumbers(loc.name, { from, to });
    put(id, { gbp: { on: to, location: loc.path, name: loc.name, title: loc.title, duplicate: loc.metadata?.duplicateLocation ?? null, verified: loc.metadata?.hasVoiceOfMerchant ?? null, diff: profileDiff(loc, want), reviews: rv.ok ? rv : { why: rv.why }, numbers: nums.ok ? nums : { why: nums.why }, all: l.locations.map((x) => ({ path: x.path, title: x.title })) } });
    return { ok: true, line: `Business Profile "${loc.title}": ${rv.ok ? `${rv.total} reviews, ${rv.average ?? "–"} stars` : rv.why}; last 30 days: ${nums.ok ? `${nums.views} views, ${nums.calls} calls, ${nums.site} site clicks, ${nums.directions} direction requests` : nums.why}.` };
  }
  async function gbpPost(id, input) { const o = out(); if (!o) return none; const g = st(id).gbp; if (!g) return { refused: "Press Read my Business Profile first." }; const r = await o.post("gbp", { text: String(input.text ?? "").trim(), link: clean(input.link), image: clean(input.image), location: g.location }); if (!r.ok) return { refused: r.why }; put(id, { gbpPosts: [...(st(id).gbpPosts ?? []), { on: today(), text: String(input.text).slice(0, 200), id: r.id, url: r.url }].slice(-100) }); return { ok: true, line: `Posted on your Business Profile${r.url ? `: ${r.url}` : ""}.` }; }
  async function gbpMatch(id) { const o = out(); if (!o) return none; const g = st(id).gbp; if (!g) return { refused: "Press Read my Business Profile first." }; const wrong = g.diff.filter((x) => !x.same && x.yours && x.what !== "address"); if (!wrong.length) return { ok: true, line: "Google already shows your name, phone and site as you wrote them." }; const r = await o.gbpMatch(g.name, Object.fromEntries(wrong.map((x) => [x.what, x.yours]))); if (!r.ok) return { refused: r.why }; return { ok: true, line: `Google's profile now has your ${r.changed.join(", ")} (Google may review a change before it shows).` }; }
  async function asks(id, input) {
    const o = out(); if (!o) return none; const g = st(id).gbp, link = clean(input.link) || load(id, "local").ask?.page || null; if (!link) return { refused: "Make the review page first (Make my review link), or give the link to send." };
    const people = listOf(input.people).slice(0, LIMITS.email.perDay), text = String(input.message ?? "").trim() || `Thank you for choosing ${clean(d.productOf(id)?.name)}. Would you leave us a review? It takes a minute: ${link}`;
    if (!people.length) return { refused: "Give the customers' e-mail addresses or phone numbers (+44…), one per line. Only people who agreed to hear from you." };
    const sent = [], refused = []; for (const p of people) { const r = p.includes("@") ? await o.email({ to: p, subject: `A review for ${clean(d.productOf(id)?.name)}?`, body: text }) : await o.sms({ to: p, body: text }); (r.ok ? sent : refused).push({ to: p.replace(/^(.).*(@.*)$/, "$1…$2").replace(/^(\+\d{3}).*(\d{2})$/, "$1…$2"), why: r.why ?? null }); if (r.rate || r.signin) break; }
    put(id, { asked: [...(st(id).asked ?? []), { on: today(), sent: sent.length, refused, link, via: g ? "profile" : "link" }].slice(-100) }); return sent.length ? { ok: true, line: `${sent.length} review requests sent${refused.length ? `; ${refused.length} not: ${refused[0].why}` : ""}.` } : { refused: refused[0]?.why ?? "Nothing was sent." };
  }
  const local = {
    press: { gbp, gbpPost, gbpMatch, asks },
    sections(id) {
      const g = st(id).gbp, s = []; if (!g) return s;
      s.push({ title: `Your Business Profile: ${g.title}`, read: `Read ${g.on} through Google's Business Profile APIs, with your own sign-in.${g.duplicate ? ` Google marks this profile as a duplicate of ${g.duplicate}.` : ""}`, table: { cols: ["What", "Google shows", "Your record", "Same"], rows: g.diff.map((x) => [x.what, x.google ?? "–", x.yours ?? "–", x.same ? "yes" : "no"]) } });
      if (g.numbers?.views !== undefined) s.push({ title: "The last 30 days on Google", read: `Google's own figures, ${g.numbers.from} to ${g.numbers.to}.`, table: { cols: ["Views on Maps and Search", "Calls", "Site clicks", "Direction requests"], rows: [[g.numbers.views, g.numbers.calls, g.numbers.site, g.numbers.directions]] } });
      if (g.reviews?.reviews) s.push({ title: `${g.reviews.total} reviews, ${g.reviews.average ?? "–"} stars`, read: `${g.reviews.reviews.filter((r) => !r.answered).length} wait for your answer.`, table: { cols: ["Stars", "Review", "On", "Answered"], rows: g.reviews.reviews.slice(0, 30).map((r) => [r.stars ?? "–", r.text.slice(0, 200), r.on, r.answered ? "yes" : "no"]) } });
      return s;
    },
    fields: () => [{ name: "text", label: "Business Profile post (no phone number; up to 1,500 characters)", value: "", kind: "area" }, { name: "people", label: "Customers to ask for a review: e-mail or +phone, one per line (only people who agreed)", value: "", kind: "area" }, { name: "message", label: "The request's text (empty = a short thank-you with the link)", value: "", kind: "area" }],
    buttons: [{ press: "gbp", label: "Read my Business Profile", cost: "Free" }, { press: "gbpPost", label: "Post on my Business Profile", cost: "Free" }, { press: "gbpMatch", label: "Make Google match my record", cost: "Free" }, { press: "asks", label: "Send review requests", cost: "E-mail free (your Gmail); SMS at Twilio's price" }],
  };

  /* ── aso ── */
  async function sales(id, input) { const o = out(); if (!o) return none; const day = clean(input.day) || new Date(Date.parse(today()) - 2 * 864e5).toISOString().slice(0, 10); const r = await o.appStoreSales({ vendor: clean(input.vendor) || null, day }); if (!r.ok) return { refused: r.why }; put(id, { sales: { on: today(), ...r } }); return { ok: true, line: `App Store Connect, ${day}: ${r.apps.map((a) => `${a.app} ${a.downloads} downloads`).join("; ") || "no sales rows"}.` }; }
  async function installs(id, input) { const o = out(); if (!o) return none; const month = clean(input.month) || today().slice(0, 7).replace("-", ""); const r = await o.playInstalls({ bucket: clean(input.bucket), pkg: clean(input.pkg), month }); if (!r.ok) return { refused: r.why }; put(id, { installs: { on: today(), ...r } }); return { ok: true, line: `Google Play, ${r.pkg}, ${month}: ${r.days.reduce((t, x) => t + x.installs, 0)} installs over ${r.days.length} days.` }; }
  async function terms(id, input) { const o = out(); if (!o) return none; const to = clean(input.to) || today(), from = clean(input.from) || new Date(Date.parse(to) - 30 * 864e5).toISOString().slice(0, 10); const r = await o.appleTerms({ campaign: clean(input.campaign), from, to }); if (!r.ok) return { refused: r.why }; put(id, { terms: { on: today(), ...r } }); return { ok: true, line: `${r.rows.length} search terms with Apple's own impressions, ${from} to ${to}.` }; }
  const aso = {
    press: { sales, installs, terms },
    sections(id) { const x = st(id), s = []; if (x.sales) s.push({ title: `App Store Connect, ${x.sales.day}`, read: "Apple's own sales report, read with your App Store Connect key.", table: { cols: ["App", "Apple id", "Downloads", "All units"], rows: x.sales.apps.map((a) => [a.app, a.id, a.downloads, a.units]) } }); if (x.installs) s.push({ title: `Google Play installs, ${x.installs.pkg}`, read: "Google Play's own statistics report, read from your Play Console's report bucket with your Google sign-in.", table: { cols: ["Day", "Installs", "Total"], rows: x.installs.days.map((r) => [r.on, r.installs, r.total ?? "–"]) } }); if (x.terms) s.push({ title: `Apple's own search terms: ${x.terms.rows.length}`, read: `Impressions and taps of your Apple Ads campaign per search term, ${x.terms.from} to ${x.terms.to}: Apple's own figures of how often each term was searched where your ad could show.`, table: { cols: ["Search term", "Impressions", "Taps"], rows: x.terms.rows.slice(0, 100).map((r) => [r.term, r.impressions, r.taps]) } }); return s; },
    fields: () => [{ name: "vendor", label: "App Store Connect vendor number", value: "" }, { name: "bucket", label: "Play Console report bucket (pubsite_prod_…)", value: "" }, { name: "pkg", label: "Android package name", value: "" }, { name: "campaign", label: "Apple Ads campaign id", value: "" }],
    buttons: [{ press: "sales", label: "Read App Store Connect sales", cost: "Free" }, { press: "installs", label: "Read Google Play installs", cost: "Free" }, { press: "terms", label: "Apple's own search terms (Apple Ads)", cost: "Free to read; the campaign spends what you set in Apple Ads" }],
  };

  /* ── site: WEB-18 ── */
  async function redirects(id, input) {
    const o = out(); if (!o) return none; const rows = (load(id, "site").redirects?.rows ?? []).map((r) => ({ from: r.from, to: r.to ?? r.best ?? r.url ?? null })).filter((r) => r.from && r.to).slice(0, 50), wp = d.wordpressOf?.(id) ?? null;
    if (!rows.length) return { refused: "Press Find dead addresses first: the redirects come from that list." };
    if (!wp?.site || !wp.user || !wp.password) return { refused: "Connect your WordPress site first (Publishing → WordPress: the site, your user name and an application password)." };
    let done = 0; const fail = []; for (const r of rows) { const x = await o.wpRedirect({ site: wp.site, user: wp.user, password: wp.password, from: new URL(r.from, wp.site).pathname, to: r.to }); if (x.ok) done++; else { fail.push(x.why); if (/plugin|refused|answer/.test(x.why)) break; } }
    keep(id, "site", { ...load(id, "site"), redirectsPut: { on: today(), done, fail: fail.slice(0, 5) } }); return done ? { ok: true, line: `${done} redirects put on your WordPress site${fail.length ? `; ${fail.length} not: ${fail[0]}` : ""}.` } : { refused: fail[0] };
  }
  /* INT-05: the same landing-page rows as the Analytics export, read straight from Google Analytics with the client's sign-in */
  async function ga4(id, input) {
    const o = out(); if (!o) return none; const to = today(), from = new Date(Date.parse(to) - 28 * 864e5).toISOString().slice(0, 10), r = await o.ga4Csv({ property: clean(input.property), from, to }); if (!r.ok) return { refused: r.why };
    const x = landingOf(r.csv); if (x.why) return { refused: "Google Analytics gave no landing pages for the last 28 days." }; keep(id, "site", { ...load(id, "site"), landing: { on: today(), ...x, rows: x.rows.slice(0, 500), via: `Google Analytics API, ${from} to ${to}` } });
    return { ok: true, line: `${x.total} sessions on ${x.rows.length} landing pages in 28 days${x.ai === null ? "" : `; ${x.ai} came from AI assistants`} (Google Analytics, read with your sign-in).` };
  }
  const site = { press: { putredirects: redirects, ga4 }, sections: (id) => { const p = load(id, "site").redirectsPut; return p ? [{ title: `Redirects on your WordPress site: ${p.done}`, read: `Put ${p.on} through the Redirection plugin.${p.fail.length ? ` Not put: ${p.fail.join("; ")}` : ""}` }] : []; }, fields: () => [{ name: "property", label: "Google Analytics property id (for Read my visits)", value: "" }], buttons: [{ press: "putredirects", label: "Put the redirects on my WordPress site", cost: "Free" }, { press: "ga4", label: "Read my visits from Google Analytics", cost: "Free" }] };

  /* ── backlinks: BL-07 ── */
  async function sendOutreach(id) {
    const o = out(); if (!o) return none; const b = load(id, "backlinks"), mails = (b.emails?.rows ?? []).filter((m) => m.contact?.email && !m.sent).slice(0, 10);
    if (!mails.length) return { refused: "No outreach e-mail with an address waits: press Write outreach e-mails first." };
    let n = 0, why = null; for (const m of mails) { const r = await o.email({ to: m.contact.email, subject: m.subject, body: m.body }); if (!r.ok) { why = r.why; if (r.signin || r.rate) break; continue; } m.sent = today(); n++; }
    keep(id, "backlinks", b); return n ? { ok: true, line: `${n} outreach e-mails sent from your Gmail${why ? `; stopped: ${why}` : ""}.` } : { refused: why };
  }
  const backlinks = { press: { sendOutreach }, sections: () => [], fields: () => [], buttons: [{ press: "sendOutreach", label: "Send the outreach e-mails from my Gmail", cost: "Free" }] };

  return { parts: { social, local, aso, site, backlinks }, due: (id) => due(id).catch(() => null) };
}
