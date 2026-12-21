/**
 * RR-493 · EVERY WRITING FEATURE WITH A CHATGPT KEY TOO. Articles, captions, titles, page text, alt text and checks were written for one AI
 * (Claude's request and answer shape), and a client who connected ChatGPT was told "another AI in this version". This turns such a request into
 * OpenAI's own (the Responses API, developers.openai.com) and its answer back, so every feature, its checks and its price line stay the same.
 *   · A ChatGPT key goes ONLY to api.openai.com: a request that carries it and cannot be turned is refused here, never sent on.
 *   · The key is known to this process only (a Set in memory); never written, never logged.
 *   · The model that answered is named in the answer, so the money is counted at that model's own price (desktop/ai-coach.mjs PRICES).
 *   · OpenAI cites an address, not the page's words: the app's own checks read the page itself, as they always did.
 */
export const BRIDGE = Object.freeze({ url: "https://api.openai.com/v1/responses", big: "gpt-6.1-terra", small: "gpt-6-luna", thinkingTokens: 6000 });

/** OpenAI's strict JSON needs every object closed with all its fields required; anything looser goes unstrict (the app reads and checks it anyway) */
export function strictOk(s) {
  if (!s || typeof s !== "object") return true;
  if (s.type === "object" || s.properties) { const k = Object.keys(s.properties ?? {}); if (s.additionalProperties !== false || k.some((x) => !(s.required ?? []).includes(x))) return false; if (!k.every((x) => strictOk(s.properties[x]))) return false; }
  return strictOk(s.items) && (s.anyOf ?? []).every(strictOk);
}
const textOf = (x) => (typeof x === "string" ? x : (x ?? []).filter((b) => b?.type === "text").map((b) => b.text).join("\n"));
const part = (b) => (b?.type === "text" ? { type: "input_text", text: b.text } : b?.type === "image" ? { type: "input_image", image_url: b.source?.type === "base64" ? `data:${b.source.media_type};base64,${b.source.data}` : b.source?.url } : null);

/** Claude's request body → OpenAI's, or null when it holds something this cannot turn */
export function toOpenAi(b, model = /haiku/.test(b?.model ?? "") ? BRIDGE.small : BRIDGE.big) {
  if (!b?.messages?.length || (b.tools ?? []).some((t) => !/^web_search/.test(t?.type ?? ""))) return null;
  const input = []; for (const m of b.messages) { if (typeof m.content === "string") input.push({ role: m.role, content: m.content }); else { const parts = (m.content ?? []).map(part); if (parts.some((p) => !p)) return null; input.push({ role: m.role, content: parts }); } }
  const schema = b.output_config?.format?.schema, search = (b.tools ?? []).length > 0, effort = ["low", "medium", "high"].includes(b.output_config?.effort) ? b.output_config.effort : "low";
  return { model, ...(b.system ? { instructions: textOf(b.system) } : {}), input, store: false, reasoning: { effort }, max_output_tokens: (b.max_tokens ?? 4000) + BRIDGE.thinkingTokens,
    ...(schema ? { text: { format: { type: "json_schema", name: "answer", schema, strict: strictOk(schema) } } } : {}), ...(search ? { tools: [{ type: "web_search" }], max_tool_calls: b.tools[0].max_uses ?? 3, include: ["web_search_call.action.sources"] } : {}) };
}
/** OpenAI's answer → Claude's shape. `blocked`: sites whose results are left out */
export function fromOpenAi(j, model, blocked = []) {
  const out = j?.output ?? [], host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } }, may = (u) => /^https?:\/\//.test(u ?? "") && !blocked.some((d) => host(u) === d || host(u).endsWith(`.${d}`));
  const texts = out.filter((o) => o?.type === "message").flatMap((o) => o.content ?? []), refused = texts.some((c) => c?.type === "refusal"), searches = out.filter((o) => o?.type === "web_search_call"), pages = new Map();
  for (const t of texts) for (const a of t.annotations ?? []) if (a?.type === "url_citation" && may(a.url)) pages.set(a.url, a.title ?? "");
  for (const s of searches) for (const x of s.action?.sources ?? []) if (may(x?.url) && !pages.has(x.url)) pages.set(x.url, x.title ?? "");
  const content = [...(searches.length ? [{ type: "web_search_tool_result", content: [...pages].map(([url, title]) => ({ type: "web_search_result", url, title })) }] : []),
    ...texts.filter((c) => c?.type === "output_text").map((c) => ({ type: "text", text: c.text, ...((c.annotations ?? []).length ? { citations: c.annotations.filter((a) => a?.type === "url_citation" && may(a.url)).map((a) => ({ type: "web_search_result_location", url: a.url, title: a.title ?? "", cited_text: "" })) } : {}) }))];
  return { type: "message", role: "assistant", model: String(j?.model ?? model).replace(/-\d{4}-\d{2}-\d{2}$/, ""), content, stop_reason: refused ? "refusal" : j?.status === "incomplete" ? "max_tokens" : "end_turn", usage: { input_tokens: j?.usage?.input_tokens ?? 0, output_tokens: j?.usage?.output_tokens ?? 0, server_tool_use: { web_search_requests: searches.length } } };
}

/** RR-493 (live: a long article answer was cut after minutes of silence on the line): a long answer is sent piece by piece; the last event holds all of it */
export async function readAnswerOf(r) {
  if (!/event-stream/.test(r.headers?.get?.("content-type") ?? "")) return r.json().catch(() => null);
  let last = null; const text = await r.text();
  for (const line of text.split(/\r?\n/)) { if (!line.startsWith("data:")) continue; let e = null; try { e = JSON.parse(line.slice(5)); } catch { continue; } if (["response.completed", "response.incomplete"].includes(e?.type)) last = e.response; else if (e?.type === "response.failed" || e?.type === "error") return { failed: e.response?.error?.code ?? e.code ?? "error" }; }
  return last ?? { failed: "cut" };
}
export const LONG = 12000;

/** the one door: fetch for the app. own(key) says "this key is ChatGPT's"; every other request passes untouched */
export function aiBridge({ fetchImpl, url = BRIDGE.url } = {}) {
  const ours = new Set(), answer = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const keyOf = (u, init) => { try { return new Headers(init?.headers ?? (typeof u === "object" ? u?.headers : undefined) ?? {}).get("x-api-key"); } catch { return null; } };
  return {
    own(key) { if (key) ours.add(key); return key; },
    async fetch(u, init) {
      const key = ours.size ? keyOf(u, init) : null; if (!key || !ours.has(key)) return fetchImpl(u, init);
      let body = null; try { body = JSON.parse(init.body); } catch { body = null; }
      const to = /\/v1\/messages$/.test(new URL(String(u?.url ?? u)).pathname) ? toOpenAi(body) : null;
      if (!to) return answer(400, { error: { message: "this request has no ChatGPT form" } });
      const blocked = (body.tools ?? []).flatMap((t) => t.blocked_domains ?? []), send = (b) => fetchImpl(url, { method: "POST", signal: init.signal, headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify(b.max_output_tokens >= LONG ? { ...b, stream: true } : b) });
      /* the line broke before any answer came: once more, never when the app itself stopped waiting */
      const again = async (b) => { try { return await send(b); } catch (e) { if (init.signal?.aborted) throw e; return send(b); } };
      let r = await again(to); if (r.status === 404 && to.model !== BRIDGE.small) r = await again({ ...to, model: BRIDGE.small });
      const j = await readAnswerOf(r); if (r.ok && (!j || j.failed)) return answer(502, { error: { message: String(j?.failed ?? "no answer") } }); if (!r.ok) return answer(r.status, { error: { message: String(j?.error?.code ?? j?.error?.type ?? "error") } });
      return answer(200, fromOpenAi(j, to.model, blocked));
    },
  };
}
