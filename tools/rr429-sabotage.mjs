#!/usr/bin/env node
/**
 * 🔴 RR-429 SABOTAGE · each rule the round adds must turn RED when broken: break one file, run test/rr429-links.test.mjs, require exit != 0
 * AND the named test failing, restore the file byte for byte (sha256 checked), and finally require a GREEN clean run.
 *   node tools/rr429-sabotage.mjs
 * (The tokens it plants are built from parts, so this file never trips the no-send gate itself.)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

const SEND = ["/", "send"].join(""), MSEND = ["messages", "send"].join("/");
const CASES = [
  { rule: "a Gmail SEND call added to google-connect (built from the drafts address)", file: "desktop/google-connect.mjs", from: "    signOut() { keys.remove(KEYS.refresh); access = null; },",
    to: `    async sendDraft(id) { const t = await token(); return fetchImpl(\`\${ep.gmail}${SEND}\`, { method: "POST", headers: { authorization: \`Bearer \${t}\` }, body: JSON.stringify({ id }) }); },\n    signOut() { keys.remove(KEYS.refresh); access = null; },`, fail: "1 · NO SEND PATH" },
  { rule: "a Gmail messages-send address written into the links job", file: "desktop/links-job.mjs", from: "const NETWORK = [\"almiworld.com\"];", to: `const NETWORK = ["almiworld.com"]; const _x = "https://gmail.googleapis.com/gmail/v1/users/me/${MSEND}";`, fail: "1 · NO SEND PATH" },
  { rule: "never twice: a site offered before is offered again", file: "desktop/links-autopilot.mjs", from: "export const offeredBefore = (st, domain) => Boolean(st.offered[String(domain).toLowerCase()]);", to: "export const offeredBefore = (st, domain) => false && Boolean(st.offered[String(domain).toLowerCase()]);", fail: "4 · NEVER TWICE" },
  { rule: "10 a week: the cap is raised to 11", file: "desktop/links-autopilot.mjs", from: "perWeek: 10,", to: "perWeek: 11,", fail: "5 · 10 A WEEK" },
  { rule: "10 a week: the week's count is not checked", file: "desktop/links-autopilot.mjs", from: "export const roomThisWeek = (st, now) => Math.max(0, LINKS.perWeek - st.ideas.filter((i) => i.week === isoWeek(now)).length);", to: "export const roomThisWeek = (st, now) => LINKS.perWeek + 0 * st.ideas.length;", fail: "5 · 10 A WEEK" },
  { rule: "a guessed address: with none published, the contact falls back to info@<site>", file: "desktop/links-autopilot.mjs", from: "?? emails.find((e) => MAILBOX.test(e)) ?? null;", to: "?? emails.find((e) => MAILBOX.test(e)) ?? `info@${host}`;", fail: "9 · CONTACT" },
  { rule: "another company's address is taken as the site's contact", file: "desktop/links-autopilot.mjs", from: "?? emails.find((e) => MAILBOX.test(e)) ?? null;", to: "?? emails.find((e) => MAILBOX.test(e)) ?? emails[0] ?? null;", fail: "9 · CONTACT" },
  { rule: "a header can be added through the draft's address", file: "desktop/links-autopilot.mjs", from: "  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}$/i.test(String(to))) throw new Error(\"not one plain e-mail address\");", to: "  if (!String(to).includes(\"@\")) throw new Error(\"not one plain e-mail address\");", fail: "3 · a draft's address" },
];
const sha = (s) => createHash("sha256").update(s).digest("hex");
const run = () => spawnSync(process.execPath, ["--test", "test/rr429-links.test.mjs"], { encoding: "utf8", windowsHide: true });
const out = [];
for (const c of CASES) {
  const raw = readFileSync(c.file, "utf8"), before = sha(raw), crlf = raw.includes("\r\n"), lf = raw.replace(/\r\n/g, "\n");
  if (lf.split(c.from).length !== 2) throw new Error(`anchor missing or not unique: ${c.rule}`);
  try {
    const bad = lf.replace(c.from, c.to); writeFileSync(c.file, crlf ? bad.replace(/\n/g, "\r\n") : bad);
    const r = run(), text = r.stdout + r.stderr, failed = text.split("\n").filter((l) => /^✖ \d+ ·/.test(l.trim())).map((l) => l.trim().slice(0, 90));
    out.push({ rule: c.rule, red: r.status !== 0 && failed.some((l) => l.includes(c.fail)), why: failed.join(" | ") });
  } finally { writeFileSync(c.file, raw); }
  if (sha(readFileSync(c.file, "utf8")) !== before) throw new Error(`${c.file} NOT restored`);
}
const clean = run();
for (const o of out) console.log(`  [${o.red ? "RED as required" : "STAYED GREEN — BLIND"}] ${o.rule}\n      failed: ${o.why || "(nothing)"}`);
console.log(`  every file restored byte for byte (sha256); clean run: ${clean.status === 0 ? "GREEN" : "NOT GREEN"}`);
const ok = out.every((o) => o.red) && clean.status === 0;
console.log(ok ? `\nRR-429 SABOTAGE PASS — ${out.length}/${out.length} rules turn RED when broken, GREEN again after` : "\nRR-429 SABOTAGE FAIL");
process.exitCode = ok ? 0 : 1;
