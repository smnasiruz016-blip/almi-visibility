/**
 * 🔴 RR-362 item 6: a long job finished while the window is closed → a Windows notification. The words go in as data (an environment value), never as part of the command. Tests hand `spawnImpl`.
 */
import { spawn } from "node:child_process";
import { macNotifyCommand } from "./platform.mjs"; // RR-388 C
const TOAST = `$x=[Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom,ContentType=WindowsRuntime]::new();$b=[Security.SecurityElement];$x.LoadXml('<toast><visual><binding template="ToastGeneric"><text>'+$b::Escape($env:AV_TITLE)+'</text><text>'+$b::Escape($env:AV_LINE)+'</text></binding></visual></toast>');$t=[Windows.UI.Notifications.ToastNotification,Windows.UI.Notifications,ContentType=WindowsRuntime]::new($x);[Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]::CreateToastNotifier('AlmiVisibility').Show($t)`;
export function windowsToast({ title, line, spawnImpl = spawn, platform = process.platform }) {
  if (platform === "darwin") { try { const m = macNotifyCommand(title, line), c = spawnImpl(m.file, m.args, { detached: true, stdio: "ignore" }); c.on?.("error", () => {}); c.unref?.(); return true; } catch { return false; } } /* RR-388 C */
  if (platform !== "win32") return false;
  try {
    const c = spawnImpl("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(TOAST, "utf16le").toString("base64")], { detached: true, stdio: "ignore", windowsHide: true, env: { ...process.env, AV_TITLE: String(title).slice(0, 80), AV_LINE: String(line).slice(0, 200) } });
    c.on?.("error", () => {}); c.unref?.(); return true;
  } catch { return false; }
}

/* ── 🔴 RR-501 (owner, 26 Dec: "they keep coming and it's not good for a client") · the client chooses which notices come, and several at once are one ── */
export const NOTICE_MODES = Object.freeze({ all: "All", important: "Only failures and actions needed", off: "Off" });
/** the choice in force; without one: only failures and actions needed. toasts: false is the older switch of the config file */
export const noticeModeOf = (config) => (Object.hasOwn(NOTICE_MODES, config?.notices ?? "") ? config.notices : config?.toasts === false ? "off" : "important");
/** a job that ended → what it is worth telling, or null (a short job that went well; one the client stopped) */
export function jobNotice(j, { longSeconds = 120 } = {}) {
  if (j.stopped) return null;
  const kind = j.needs ? "action" : j.ok ? "done" : "failed"; if (kind === "done" && j.tookSeconds < longSeconds) return null;
  return { kind, title: `${j.name ?? "AlmiVisibility"} — ${j.label}`, line: j.line ?? (j.ok ? "Done." : "It stopped. Open the app to see why.") };
}
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`, RANK = { action: 0, failed: 1, done: 2 };
/** several notices → one: "3 jobs finished", with the names under it, what needs the client first */
export function combined(list) {
  const last = new Map(); for (const x of list) { last.delete(x.title); last.set(x.title, x); } /* the same job twice is said once, with its latest end */
  const all = [...last.values()].sort((a, b) => RANK[a.kind] - RANK[b.kind]); if (all.length === 1) return { title: all[0].title, line: all[0].line };
  const n = (k) => all.filter((x) => x.kind === k).length, title = [n("done") && many(n("done"), "job finished", "jobs finished"), n("failed") && many(n("failed"), "job failed", "jobs failed"), n("action") && many(n("action"), "job needs you", "jobs need you")].filter(Boolean).join(", ");
  let line = "", k = 0; for (; k < all.length; k++) { const next = line ? `${line} · ${all[k].title}` : all[k].title; if (next.length > 170) break; line = next; }
  return { title, line: k < all.length ? `${line} · and ${all.length - k} more` : line };
}
/** holds a notice until nothing has ended for waitMs (at most maxMs), then sends ONE. The choice is asked when a notice comes and again when it goes. The same action (a refused AI key met by ten jobs) is told once an hour */
export function noticeBatch({ mode, send, waitMs = 20000, maxMs = 60000, sameMs = 3600e3, now = () => Date.now(), later = (f, ms) => { const t = setTimeout(f, ms); t.unref?.(); return t; }, cancel = clearTimeout }) {
  let held = [], first = 0, timer = null; const told = new Map(), wanted = (x) => mode() === "all" || (mode() === "important" && x.kind !== "done");
  const flush = () => { timer = null; const list = held.filter(wanted); held = []; if (list.length) send(combined(list)); };
  return Object.freeze({
    add(x) {
      if (!wanted(x)) return false; const t = now();
      if (x.kind === "action") { if (t - (told.get(x.line) ?? -Infinity) < sameMs) return false; told.set(x.line, t); }
      if (!held.length) first = t; held.push(x); if (timer) cancel(timer); timer = later(flush, Math.max(0, Math.min(waitMs, first + maxMs - t))); return true;
    },
  });
}
