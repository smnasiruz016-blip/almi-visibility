/**
 * 🔴 RR-474b (owner, 19 Dec: "with the app's key refused, Autopilot still runs and shows 0 pages are ready, with no error") · ONE WATCH OVER
 * EVERY CALL TO THE CLIENT'S AI. Some twenty places in the app call Anthropic; each read a refusal (401) in its own words, and the cycle said
 * "0 answers found" with a green tick. Every one of those calls goes through fetch, so the watch stands there: a refused key is known at
 * once, kept (also after a restart), shown in red on every screen, and the calls after it are stopped here, without leaving the computer.
 * Every few minutes one call is let through, so a key that works again clears the line by itself. The key is never kept, logged or shown.
 */
export const REFUSED_FILE = "ai-key-refused.json", RETRY_MS = 10 * 60e3;
export const KEY_SCREEN = "Settings → Your AI assistant", SERVER_KEY_SCREEN = "Pages → Autopilot → While this computer is off";
/** the one red line; where: "app" (this app's own key) or "runner" (the copy our server works with) */
export const refusedLine = (kind = "key", where = "app") => {
  const which = where === "runner" ? "The Anthropic key kept on our server" : "Your Anthropic key", screen = where === "runner" ? SERVER_KEY_SCREEN : KEY_SCREEN;
  return kind === "credit" ? `${where === "runner" ? "The Anthropic account of the key on our server" : "Your Anthropic account"} has no credit left — add credit at Anthropic, or paste another key in ${screen}.` : `${which} was refused — paste a new key in ${screen}.`;
};
/** what an answer says about the key itself: refused (401), or no credit (400 with Anthropic's own words); anything else is not about the key */
export const refusalOf = (status, text = "") => (status === 401 ? "key" : (status === 400 || status === 402 || status === 403) && /credit balance is too low/i.test(text) ? "credit" : null);

export function aiKeyWatch({ fetchImpl, bases = [], where = "app", now = () => Date.now(), load = () => null, save = () => {}, retryMs = RETRY_MS }) {
  let refused = load() ?? null, lastHit = 0, lastTry = 0;
  const roots = bases.filter(Boolean).map((b) => String(b).replace(/\/+$/, ""));
  const isAi = (u) => roots.some((b) => u.startsWith(`${b}/v1/messages`));
  const set = (kind) => { lastHit = lastTry = now(); if (!refused || refused.kind !== kind) { refused = { kind, on: new Date(now()).toISOString() }; save(refused); } };
  const clear = () => { if (refused) { refused = null; save(null); } };
  const read = async (r) => { if (r.ok) { clear(); return; } const k = refusalOf(r.status, r.status === 401 ? "" : await r.clone().text().catch(() => "")); if (k) set(k); };
  return Object.freeze({
    async fetch(input, init) {
      const u = String(input?.url ?? input); if (!isAi(u)) return fetchImpl(input, init);
      /* refused a moment ago: not sent again — the caller gets the same refusal at once */
      if (refused && now() - lastTry < retryMs) { lastHit = now(); return new Response(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "stopped in the app: the key was refused" } }), { status: 401, headers: { "content-type": "application/json" } }); }
      lastTry = now(); const r = await fetchImpl(input, init); await read(r); return r;
    },
    /** is this key good? Anthropic's list of models costs nothing. → true | false | null (no answer: nothing is known) */
    async check(key) {
      if (!key || !roots.length) return null;
      try { const r = await fetchImpl(`${roots[0]}/v1/models?limit=1`, { headers: { "x-api-key": key, "anthropic-version": "2023-06-01" }, signal: AbortSignal.timeout(20000) }); if (r.status === 401) return false; return r.ok ? true : null; } catch { return null; }
    },
    refuse: (kind = "key") => set(kind), clear,
    state: () => (refused ? { ...refused, line: refusedLine(refused.kind, where) } : null),
    line: () => (refused ? refusedLine(refused.kind, where) : null),
    /** did a job that began at t meet the refusal? */
    hitSince: (t) => Boolean(refused) && lastHit >= t,
  });
}
