/**
 * RR-339 · A DIFFERENT IMAGE ON EVERY PUBLIC PAGE (owner decision, 28 Oct 2026), drawn inline in the style of the owner's pricing image
 * (AlmiVisibility_pricing_flow.svg): the site's colours, simple drawn icons, no other company's logo or trademark, no numbers.
 * Each image is drawn twice: wide (a row of cards) and narrow (cards stacked, for a phone). CSS shows one. Each carries its own light
 * background, so it reads the same in light and dark mode; role="img" with a label, plus a <title>.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const C = Object.freeze({ coral: "#E8776A", ink: "#22203A", body: "#55536B", foot: "#7A7890", soft: "#FDECE8", line: "#F3D9C4", a: "#FFF8F1", b: "#FBE3CC" });

/* icons, centred on (x, y), about 60 px across; `c` the stroke colour */
const ICONS = {
  search: (x, y, c) => `<circle cx="${x - 7}" cy="${y - 6}" r="14" fill="none" stroke="${c}" stroke-width="5"/><line x1="${x + 3}" y1="${y + 4}" x2="${x + 15}" y2="${y + 16}" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`,
  bars: (x, y, c) => `<rect x="${x - 19}" y="${y + 4}" width="9" height="14" fill="${c}"/><rect x="${x - 5}" y="${y - 8}" width="9" height="26" fill="${c}"/><rect x="${x + 9}" y="${y - 20}" width="9" height="38" fill="${c}"/>`,
  doc: (x, y, c) => `<rect x="${x - 17}" y="${y - 22}" width="34" height="44" rx="4" fill="none" stroke="${c}" stroke-width="4"/><line x1="${x - 10}" y1="${y - 10}" x2="${x + 10}" y2="${y - 10}" stroke="${c}" stroke-width="3"/><line x1="${x - 10}" y1="${y - 1}" x2="${x + 10}" y2="${y - 1}" stroke="${c}" stroke-width="3"/><line x1="${x - 10}" y1="${y + 8}" x2="${x + 3}" y2="${y + 8}" stroke="${c}" stroke-width="3"/>`,
  trend: (x, y, c) => `<polyline points="${x - 23},${y + 14} ${x - 7},${y} ${x + 5},${y + 8} ${x + 25},${y - 16}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${x + 15},${y - 16} ${x + 25},${y - 16} ${x + 25},${y - 6}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  question: (x, y, c) => `<circle cx="${x}" cy="${y}" r="20" fill="none" stroke="${c}" stroke-width="4"/><path d="M${x - 7},${y - 6} q0,-9 8,-9 q8,0 8,8 q0,6 -8,9 v4" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/><circle cx="${x + 1}" cy="${y + 14}" r="2.6" fill="${c}"/>`,
  shield: (x, y, c) => `<path d="M${x},${y - 22} l18,7 v12 q0,16 -18,25 q-18,-9 -18,-25 v-12 z" fill="none" stroke="${c}" stroke-width="4" stroke-linejoin="round"/><polyline points="${x - 8},${y + 1} ${x - 2},${y + 7} ${x + 9},${y - 5}" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
  link: (x, y, c) => `<rect x="${x - 24}" y="${y - 8}" width="26" height="16" rx="8" fill="none" stroke="${c}" stroke-width="4" transform="rotate(-35 ${x} ${y})"/><rect x="${x - 2}" y="${y - 8}" width="26" height="16" rx="8" fill="none" stroke="${c}" stroke-width="4" transform="rotate(-35 ${x} ${y})"/>`,
  person: (x, y, c) => `<circle cx="${x}" cy="${y - 13}" r="6" fill="${c}"/><line x1="${x - 16}" y1="${y - 3}" x2="${x + 16}" y2="${y - 3}" stroke="${c}" stroke-width="4" stroke-linecap="round"/><line x1="${x}" y1="${y - 4}" x2="${x}" y2="${y + 8}" stroke="${c}" stroke-width="4"/><polyline points="${x - 9},${y + 20} ${x},${y + 7} ${x + 9},${y + 20}" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
  gear: (x, y, c) => `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="${c}" stroke-width="4"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<line x1="${x}" y1="${y - 14}" x2="${x}" y2="${y - 20}" stroke="${c}" stroke-width="5" stroke-linecap="round" transform="rotate(${a} ${x} ${y})"/>`).join("")}`,
  type: (x, y, c) => `<rect x="${x - 24}" y="${y - 14}" width="48" height="28" rx="6" fill="none" stroke="${c}" stroke-width="4"/><line x1="${x - 12}" y1="${y - 6}" x2="${x - 12}" y2="${y + 6}" stroke="${c}" stroke-width="3"/><line x1="${x - 4}" y1="${y + 2}" x2="${x + 14}" y2="${y + 2}" stroke="${c}" stroke-width="3" stroke-dasharray="3 3"/>`,
  globe: (x, y, c) => `<circle cx="${x}" cy="${y}" r="20" fill="none" stroke="${c}" stroke-width="4"/><ellipse cx="${x}" cy="${y}" rx="9" ry="20" fill="none" stroke="${c}" stroke-width="3"/><line x1="${x - 20}" y1="${y}" x2="${x + 20}" y2="${y}" stroke="${c}" stroke-width="3"/>`,
  download: (x, y, c) => `<line x1="${x}" y1="${y - 20}" x2="${x}" y2="${y + 4}" stroke="${c}" stroke-width="5" stroke-linecap="round"/><polyline points="${x - 10},${y - 6} ${x},${y + 5} ${x + 10},${y - 6}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${x - 20},${y + 6} ${x - 20},${y + 18} ${x + 20},${y + 18} ${x + 20},${y + 6}" fill="none" stroke="${c}" stroke-width="4" stroke-linejoin="round"/>`,
  screen: (x, y, c) => `<rect x="${x - 24}" y="${y - 18}" width="48" height="30" rx="4" fill="none" stroke="${c}" stroke-width="4"/><line x1="${x - 10}" y1="${y + 20}" x2="${x + 10}" y2="${y + 20}" stroke="${c}" stroke-width="4" stroke-linecap="round"/><line x1="${x}" y1="${y + 12}" x2="${x}" y2="${y + 20}" stroke="${c}" stroke-width="4"/><polyline points="${x - 8},${y - 3} ${x - 2},${y + 3} ${x + 9},${y - 8}" fill="none" stroke="${c}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  key: (x, y, c) => `<circle cx="${x - 10}" cy="${y}" r="10" fill="none" stroke="${c}" stroke-width="4"/><line x1="${x}" y1="${y}" x2="${x + 24}" y2="${y}" stroke="${c}" stroke-width="4" stroke-linecap="round"/><line x1="${x + 17}" y1="${y}" x2="${x + 17}" y2="${y + 9}" stroke="${c}" stroke-width="4" stroke-linecap="round"/><line x1="${x + 24}" y1="${y}" x2="${x + 24}" y2="${y + 7}" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`,
  plus: (x, y, c) => `<rect x="${x - 20}" y="${y - 20}" width="40" height="40" rx="8" fill="none" stroke="${c}" stroke-width="4"/><line x1="${x}" y1="${y - 10}" x2="${x}" y2="${y + 10}" stroke="${c}" stroke-width="4" stroke-linecap="round"/><line x1="${x - 10}" y1="${y}" x2="${x + 10}" y2="${y}" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`,
};

/** One image: a title, 3–5 steps { icon, title, lines: [two short lines] }, a footer; the last step coloured when `highlight`; arrows when `flow`.
 * RR-498: plain HTML with one small icon per step, the same words, one drawing for every width (it was two whole SVGs, a wide and a phone one, on every page). */
export function flowImage({ id, title, steps, foot, label, highlight = true, flow = true }) {
  const n = steps.length;
  return `<figure class="flowimg${flow ? " flow" : ""}" data-image="${id}" aria-label="${esc(label)}"><p class="fi-t">${esc(title)}</p><ol>${steps.map((s, i) => { const hot = highlight && i === n - 1; return `<li${hot ? ' class="hot"' : ""}><svg viewBox="0 0 68 68" width="56" height="56" aria-hidden="true">${ICONS[s.icon](34, 34, hot ? "#22203A" : "#C2412D")}</svg><div><b>${esc(s.title)}</b><span>${esc(s.lines.join(" "))}</span></div></li>`; }).join("")}</ol><figcaption>${esc(foot)}</figcaption></figure>`;
}

export const FLOW_CSS = `.flowimg{margin:28px auto 0;max-width:1100px;padding:24px;border-radius:22px;background:#FFF3E6;color:#22203A;border:1px solid #F3D9C4}.fi-t{margin:0 0 16px;text-align:center;font-size:20px;font-weight:700}
.flowimg ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px}.flowimg li{padding:16px;border-radius:16px;background:#fff;border:1px solid #F3D9C4;text-align:center}.flowimg li.hot{background:#F4A08F}
.flowimg li svg{display:block;margin:0 auto 8px}.flowimg li b,.flowimg li span{display:block}.flowimg li span{margin-top:4px;font-size:15px}.flowimg figcaption{margin-top:14px;text-align:center;font-size:14px;color:#55536B}
@media (max-width:640px){.flowimg{padding:16px}.flowimg ol{grid-template-columns:1fr;gap:8px}.flowimg li{display:flex;align-items:center;gap:12px;text-align:left;padding:10px 12px}.flowimg li svg{width:40px;height:40px;margin:0;flex:none}}`;

/* the five images. The PRICING one is the owner's own image (AlmiVisibility_pricing_flow.svg, 28 Oct 2026), word for word. */
export const IMG = Object.freeze({
  pricing: flowImage({ id: "img-pricing", label: "How AlmiVisibility gets you found: check your site, real demand, pages that answer, get found", title: "How AlmiVisibility gets you found", foot: "Real research · No risky backlinks · Your data stays on your computer", steps: [
    { icon: "search", title: "1. Check your site", lines: ["Score, links, security", "and what to fix first"] },
    { icon: "bars", title: "2. Real demand", lines: ["What people want to know", "and the questions they ask"] },
    { icon: "doc", title: "3. Pages that answer", lines: ["Plans and drafts,", "every fact with a source"] },
    { icon: "trend", title: "4. Get found", lines: ["Pages made for Google", "and for AI answers"] }] }),
  home: flowImage({ id: "img-home", label: "From your website to being found: your site today, what people search, pages that answer", title: "From your website to being found", foot: "Free score first · No card needed · Plans from $30 a month", steps: [
    { icon: "screen", title: "Your site today", lines: ["What search engines", "and AI assistants can read"] },
    { icon: "question", title: "What people search", lines: ["The real questions", "people want answered"] },
    { icon: "doc", title: "Pages that answer", lines: ["Drafts in your own design,", "each fact with its source"] }] }),
  score: flowImage({ id: "img-score", flow: false, highlight: false, label: "What the free score checks: technical basics, content, accessibility, links and security", title: "What the free score checks", foot: "Up to 10 public pages · robots.txt obeyed · We keep the site address, its score and the date · Never your name, email or IP address", steps: [ // RR-414 addition: shown only on the sales home, which keeps each test
    { icon: "gear", title: "Technical", lines: ["Canonical, language, mobile", "view and structured data"] },
    { icon: "doc", title: "Content", lines: ["Titles, descriptions", "and one main heading"] },
    { icon: "person", title: "Accessibility", lines: ["Text that describes", "each image"] },
    { icon: "link", title: "Links", lines: ["Links on your pages", "that do not open"] },
    { icon: "shield", title: "Security", lines: ["Your pages open", "only over HTTPS"] }] }),
  finder: flowImage({ id: "img-finder", label: "The free keyword finder: type a word, pick a country, see Google's searches", title: "How the keyword finder works", foot: "Google's own figures · No account needed · Nothing about you is stored", steps: [
    { icon: "type", title: "1. Type a word", lines: ["A product, a service", "or a topic"] },
    { icon: "globe", title: "2. Pick a country", lines: ["Or all countries", "together"] },
    { icon: "bars", title: "3. See the searches", lines: ["Keyword ideas with Google's", "average monthly searches"] }] }),
  download: flowImage({ id: "img-download", label: "Start in four steps: download, install, add your product, paste your key", title: "Start in four steps", foot: "Windows 10 or 11 · Your data stays on your computer", steps: [
    { icon: "download", title: "1. Download", lines: ["The installer for", "Windows"] },
    { icon: "screen", title: "2. Install", lines: ["Next, Install, Finish —", "like any program"] },
    { icon: "plus", title: "3. Add your product", lines: ["Your website, product", "or YouTube channel"] },
    { icon: "key", title: "4. Paste your key", lines: ["Your plan switches on", "within a minute"] }] }),
});
