/** RR-495d · BL-10: the second level of the link picture is asked on the 0–100 scale its screen names.
 *  Live on 22 Dec it showed 641, 638… beside "Site rank is DataForSEO's own 0–100 number". Fails on main: graphRequest is new. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { graphRequest, GRAPH } from "../desktop/links-more.mjs";

test("BL-10 · the referring-domains request asks for ranks on the 0–100 scale", () => {
  const r = graphRequest("theguardian.com");
  assert.equal(r.rank_scale, "one_hundred");
  assert.deepEqual(r, { target: "theguardian.com", limit: GRAPH.second + 2, order_by: ["rank,desc"], exclude_internal_backlinks: true, rank_scale: "one_hundred" });
});

test("BL-10 · the graph step sends exactly that request, and every Backlinks call in the module names its scale", () => {
  const src = readFileSync(new URL("../desktop/links-more.mjs", import.meta.url), "utf8");
  assert.match(src, /b\.live\(GRAPH\.path, graphRequest\(f\.domain\),/);
  const calls = src.match(/b\.live\((?:LINKS_MORE\.summary|GRAPH\.path)[^)]*\)/g) ?? [];
  assert.ok(calls.length >= 2);
  for (const c of calls) assert.ok(/rank_scale: "one_hundred"|graphRequest\(/.test(c), c);
});
