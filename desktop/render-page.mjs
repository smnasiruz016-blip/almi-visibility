/**
 * RR-492 WEB-01 · A page that is empty until JavaScript runs, read after it ran. Uses the Edge (or Chrome) already on the computer, hidden,
 * with an empty throw-away profile: no sign-in, no cookies of the user. One page at a time. Null when there is no browser or it fails:
 * the page is then reported as "empty until JavaScript runs", never guessed.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const ROOTS = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
export const browserPath = () => [...ROOTS.map((r) => join(r, "Microsoft", "Edge", "Application", "msedge.exe")), ...ROOTS.map((r) => join(r, "Google", "Chrome", "Application", "chrome.exe")), "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => existsSync(p)) ?? null;
export async function renderPage(url, { exe = browserPath(), timeoutMs = 30000, userAgent = null } = {}) {
  if (!exe || !/^https?:\/\//i.test(url)) return null;
  const profile = mkdtempSync(join(tmpdir(), "almivis-render-"));
  try {
    return await new Promise((done) => execFile(exe, ["--headless=new", "--disable-gpu", "--disable-extensions", "--no-first-run", "--disable-sync", "--mute-audio", `--user-data-dir=${profile}`, ...(userAgent ? [`--user-agent=${userAgent}`] : []), "--virtual-time-budget=8000", "--dump-dom", new URL(url).href], { timeout: timeoutMs, maxBuffer: 8_000_000, windowsHide: true, encoding: "utf8" }, (e, out) => done(!e && /<html/i.test(out) ? out : null)));
  } finally { try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* a left-over folder in the temp directory harms nothing */ } }
}
