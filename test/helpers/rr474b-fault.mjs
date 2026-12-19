/** RR-474b, TESTS ONLY: start the real app with one line of one module changed while it is read. No file on disk is touched.
 *  RR474B_FAULT = JSON { file, from, to }; the line must be there exactly once, or the app does not start. */
import { registerHooks } from "node:module";
const F = process.env.RR474B_FAULT ? JSON.parse(process.env.RR474B_FAULT) : null;
if (F) registerHooks({
  load(url, context, next) {
    const r = next(url, context); if (!url.endsWith(F.file)) return r;
    const t = Buffer.isBuffer(r.source) || r.source instanceof Uint8Array ? Buffer.from(r.source).toString("utf8") : String(r.source); if (t.split(F.from).length !== 2) throw new Error(`fault anchor found ${t.split(F.from).length - 1} times in ${F.file}`);
    return { ...r, source: t.replace(F.from, () => F.to) };
  },
});
