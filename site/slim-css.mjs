/**
 * RR-498 · EACH PUBLIC PAGE CARRIES ONLY THE CSS IT USES. The site has one stylesheet for the public pages, the owner's pages and the admin; every page
 * used to carry all of it (34 KB on the home). slimCss(css, html) keeps a rule only when every class, id and element its selector names is in the page,
 * and drops comments and spare white space. What a script adds later (site/pages.mjs SCORE_JS adds "busy") is named in `keep`.
 * Not used on the owner's and admin pages: their scripts add their own classes.
 */
const clean = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
/** the css as a list: { sel, body } for a rule, { at, rules } for @media and @supports, { at, body } for @keyframes and the rest */
export function parseCss(css) {
  const t = clean(css), out = []; let i = 0;
  while (i < t.length) {
    const open = t.indexOf("{", i); if (open < 0) break;
    const head = t.slice(i, open).trim(); let depth = 1, j = open + 1;
    for (; j < t.length && depth; j++) { if (t[j] === "{") depth++; else if (t[j] === "}") depth--; }
    const body = t.slice(open + 1, j - 1).trim(); i = j;
    if (/^@(media|supports)/.test(head)) out.push({ at: head, rules: parseCss(body) }); else if (head.startsWith("@")) out.push({ at: head, body }); else out.push({ sel: splitTop(head), body });
  }
  return out;
}
/** a selector list, split at its commas (never at a comma inside brackets) */
function splitTop(s) { const out = []; let d = 0, from = 0; for (let i = 0; i < s.length; i++) { if (s[i] === "(") d++; else if (s[i] === ")") d--; else if (s[i] === "," && !d) { out.push(s.slice(from, i).trim()); from = i + 1; } } out.push(s.slice(from).trim()); return out.filter(Boolean); }
const PARSED = new Map(), parsed = (css) => { let p = PARSED.get(css); if (!p) { p = parseCss(css); if (PARSED.size > 40) PARSED.clear(); PARSED.set(css, p); } return p; };
/** the classes, ids and element names a page holds */
export function namesIn(html) {
  const names = new Set(["html", "body"]);
  for (const m of html.matchAll(/<([a-z][a-z0-9-]*)/gi)) names.add(m[1].toLowerCase());
  for (const m of html.matchAll(/\sclass="([^"]*)"/g)) for (const c of m[1].split(/\s+/)) if (c) names.add(`.${c}`);
  for (const m of html.matchAll(/\sid="([^"]*)"/g)) names.add(`#${m[1]}`);
  return names;
}
/** what one selector needs: attribute values, pseudo-classes and what a :not() holds are no need */
export function needs(sel) {
  const s = sel.replace(/:not\([^)]*\)/g, "").replace(/\[[^\]]*\]/g, "").replace(/::?[a-z-]+/gi, " ").replace(/[()]/g, " ");
  return [...s.matchAll(/[.#][A-Za-z_][\w-]*/g)].map((m) => m[0]).concat([...s.matchAll(/(?:^|[\s>+~])([a-z][a-z0-9]*)/gi)].map((m) => m[1].toLowerCase()));
}
const tight = (b) => b.replace(/\s*([:;,])\s*/g, "$1").replace(/;$/, "");
export function slimCss(css, html, { keep = [] } = {}) {
  const have = namesIn(html); for (const k of keep) have.add(k);
  const pick = (rules) => rules.map((r) => {
    if (r.sel) { const sel = r.sel.filter((x) => needs(x).every((n) => have.has(n))); return sel.length ? `${sel.join(",")}{${tight(r.body)}}` : ""; }
    if (r.rules) { const inner = pick(r.rules); return inner ? `${r.at}{${inner}}` : ""; }
    return `${r.at}{${tight(r.body)}}`;
  }).join("");
  const out = pick(parsed(css));
  /* an animation nothing uses any more goes too */
  return out.replace(/@keyframes ([\w-]+)\{(?:[^{}]*\{[^{}]*\})*\}/g, (m, n) => (new RegExp(`animation(?:-name)?:[^;}]*\\b${n}\\b`).test(out) ? m : ""));
}
