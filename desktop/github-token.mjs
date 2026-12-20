/**
 * 🔴 RR-474c (owner, 20 Dec: "One GitHub token for all products") · ONE SHARED GITHUB TOKEN, kept once for the whole app, and a product's own
 * token only where the client set one.
 *   · Every place in the app asks the key store for "this product's GitHub token". sharedGithubKeys stands in front of the store: a product
 *     with no token of its own gets the shared one, so no place has to know about it.
 *   · GitHub refuses a product's own token (401, no right, or it cannot see the repository) → the SAME request is asked once more with the
 *     shared token. Only when GitHub accepts that one is the own token marked refused; from then on the shared one is used at once, and the
 *     app says so (fallbackLine). A refused request changed nothing, so asking again is safe. A speed limit is never a refusal.
 * Only the NAME of a refused token's place is kept, never a token, its length or its ending; no answer of this module carries one.
 */
import { createHash, timingSafeEqual } from "node:crypto";

/** not a name a product can get: those all begin with the target's own key name (GITHUB_TOKEN_…) */
export const SHARED_GITHUB = "VISIBILITY_SHARED_GITHUB_TOKEN", GITHUB_REFUSED_FILE = "github-token-refused.json", SHARED_SCREEN = "App settings → GitHub token";
export const fallbackLine = (name) => `${name}'s own GitHub token was refused by GitHub, so the app used your shared GitHub token instead.`;

const same = (a, b) => { const h = (x) => createHash("sha256").update(String(x)).digest(); return timingSafeEqual(h(a), h(b)); };
const limited = (r, msg) => r.status === 429 || (r.status === 403 && (/rate limit/i.test(msg) || r.headers.get("x-ratelimit-remaining") === "0" || r.headers.has("retry-after")));

export function sharedGithubKeys({ keys, prefix = "GITHUB_TOKEN_", fetchImpl, bases = ["https://api.github.com"], load = () => [], save = () => {}, now = () => Date.now() }) {
  const isOwn = (name) => String(name ?? "").startsWith(prefix), shared = () => keys.get(SHARED_GITHUB), roots = bases.filter(Boolean).map((b) => `${String(b).replace(/\/+$/, "")}/`);
  const refused = new Map((load() ?? []).filter((x) => isOwn(x?.name)).map((x) => [x.name, x.on])), asked = new Set(), sees = new Set();
  const keep = () => save([...refused].map(([name, on]) => ({ name, on })));
  const forget = (name) => { for (const k of [...sees]) if (k.startsWith(`${name} `)) sees.delete(k); if (refused.delete(name)) keep(); };
  const refuse = (name) => { if (!refused.has(name)) { refused.set(name, new Date(now()).toISOString()); keep(); } };
  const store = Object.freeze({
    available: keys.available, where: keys.where, sources: (name) => keys.sources(name),
    get(name) {
      if (!isOwn(name)) return keys.get(name); const own = keys.get(name); if (!own) return shared();
      asked.add(name); return refused.has(name) ? shared() ?? own : own;
    },
    status(name) { const s = keys.status(name); if (!isOwn(name) || s.saved) return s; return keys.status(SHARED_GITHUB).saved ? Object.freeze({ saved: true, where: "your shared GitHub token", ends: null }) : s; },
    set(name, value) { const r = keys.set(name, value); if (r.ok) { if (isOwn(name)) forget(name); else if (name === SHARED_GITHUB) sees.clear(); } return r; },
    remove(name) { const r = keys.remove(name); if (isOwn(name)) { forget(name); asked.delete(name); } return r; },
  });
  /** which token this product works with now: "own" | "own-refused" (the shared one stands in) | "shared" | "none" */
  const uses = (name) => (keys.status(name).saved ? (refused.has(name) && keys.status(SHARED_GITHUB).saved ? "own-refused" : "own") : keys.status(SHARED_GITHUB).saved ? "shared" : "none");
  const ownNameOf = (token) => { for (const n of asked) { const k = keys.get(n); if (k && same(k, token)) return n; } return null; };
  const wordsOf = async (r) => { try { return String((await r.clone().json())?.message ?? ""); } catch { return ""; } };

  async function fetchWithShared(input, init) {
    const u = typeof input === "string" || input instanceof URL ? String(input) : null, root = u && roots.find((b) => u.startsWith(b)); if (!root) return fetchImpl(input, init);
    const token = /^Bearer (.+)$/.exec(new Headers(init?.headers).get("authorization") ?? "")?.[1], name = token ? ownNameOf(token) : null, common = name ? shared() : null;
    if (!name || !common || same(common, token)) return fetchImpl(input, init);
    const withKey = (k, i = init, url = input) => { const h = new Headers(i?.headers); h.set("authorization", `Bearer ${k}`); return fetchImpl(url, { ...i, headers: Object.fromEntries(h) }); };
    if (refused.has(name)) return withKey(common);
    const r = await fetchImpl(input, init); if (![401, 403, 404].includes(r.status) || limited(r, r.status === 403 ? await wordsOf(r) : "")) return r;
    /* 404 on a read is most often a file that is not there: it is about the token only when the token cannot see the repository at all */
    if (r.status === 404 && /^(?:GET|HEAD)$/i.test(init?.method ?? "GET")) {
      const repo = /^repos\/[^/?]+\/[^/?]+/.exec(u.slice(root.length))?.[0], id = `${name} ${repo}`; if (!repo || sees.has(id)) return r;
      const own = u.slice(root.length) === repo ? r : await fetchImpl(`${root}${repo}`, { headers: init.headers, signal: init.signal }).catch(() => null); if (own?.ok) sees.add(id); if (own?.status !== 404) return r;
    }
    const again = await withKey(common).catch(() => null);
    if (!again || [401, 403, 404, 429].includes(again.status) || again.status >= 500) return r; // the shared one does no better: the first answer stands
    refuse(name); return again;
  }
  return Object.freeze({
    keys: store, fetch: fetchWithShared, uses,
    /** Test connection asks the own token afresh: it may have been given the right on GitHub since */
    retry: forget,
    /** is this token good at all? GitHub's own "who am I" → true | false | null (no answer: nothing is known) */
    async check(token) { try { const r = await fetchImpl(`${roots[0]}user`, { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "AlmiVisibility" }, signal: AbortSignal.timeout(20000) }); return r.status === 401 ? false : r.ok ? true : null; } catch { return null; } },
  });
}
