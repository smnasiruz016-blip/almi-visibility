/**
 * RR-493 INT-08 · AN AI ASSISTANT ON THIS COMPUTER MAY READ THE APP'S RESULTS (Model Context Protocol, one HTTP address, JSON answers).
 * READ ONLY: five tools, each gives what the screens already show. No key, token, setting or licence is ever in an answer, nothing is started,
 * bought or changed. Off until the client turns it on; answers only to this computer (Host must be 127.0.0.1 or localhost, so a website that
 * points its own name here is refused, and a web page's Origin is refused).
 */
export const MCP_VERSION = "2025-06-18";
const id = { type: "string", description: "The product's id, from list_products" }, tool = (name, description, properties = { product: id }, required = Object.keys(properties)) => ({ name, description, inputSchema: { type: "object", properties, required, additionalProperties: false }, annotations: { readOnlyHint: true } });
export const TOOLS = Object.freeze([
  tool("list_products", "The products (websites, apps, channels) this copy of AlmiVisibility looks after.", {}),
  tool("get_numbers", "Every number the app holds for one product: what it is, measured or estimated, its source and its date."),
  tool("get_issues", "What is open to fix for one product, who acts, and the next step."),
  tool("get_keywords", "Search words kept for one product with searches a month (estimates), best first.", { product: id, limit: { type: "integer", minimum: 1, maximum: 200 } }, ["product"]),
  tool("get_ai_visibility", "In how many of N runs AI assistants named the product, by assistant and by question. Never a rank."),
]);
const SECRET = /(?:sk-ant-|sk-|ghp_|github_pat_|AIza|GOCSPX-)[\w-]{6,}/g;
export const localHost = (h) => /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(String(h ?? ""));
/** one JSON-RPC message → its answer, or null for a notification. read: { products(), numbers(id), issues(id), keywords(id, limit), ai(id) } */
export function answerMcp(msg, { read, version }) {
  const ok = (result) => ({ jsonrpc: "2.0", id: msg.id, result }), no = (code, message) => ({ jsonrpc: "2.0", id: msg?.id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return no(-32600, "Not a JSON-RPC 2.0 message."); if (msg.id === undefined) return null;
  if (msg.method === "initialize") return ok({ protocolVersion: MCP_VERSION, capabilities: { tools: {} }, serverInfo: { name: "almivisibility", version }, instructions: "Read-only results of the AlmiVisibility app on this computer. Say for each number whether it is measured or estimated, with its source and date. AI visibility is 'named in X% of N runs', never a rank." });
  if (msg.method === "ping") return ok({}); if (msg.method === "tools/list") return ok({ tools: TOOLS });
  if (msg.method !== "tools/call") return no(-32601, "This method does not exist here.");
  const { name, arguments: a = {} } = msg.params ?? {}, t = TOOLS.find((x) => x.name === name); if (!t) return no(-32602, `There is no tool "${String(name).slice(0, 60)}".`);
  const fail = (text) => ok({ content: [{ type: "text", text }], isError: true }); let data;
  if (name === "list_products") data = read.products(); else { if (!read.products().some((p) => p.id === a.product)) return fail("No product has this id. Call list_products first."); const n = Number.isInteger(a.limit) ? Math.max(1, Math.min(200, a.limit)) : 50; data = { get_numbers: () => read.numbers(a.product), get_issues: () => read.issues(a.product), get_keywords: () => read.keywords(a.product, n), get_ai_visibility: () => read.ai(a.product) }[name](); }
  return ok({ content: [{ type: "text", text: JSON.stringify(data ?? [], null, 1).replace(SECRET, "[removed]") }] });
}
