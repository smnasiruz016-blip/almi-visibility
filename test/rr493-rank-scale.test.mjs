// RR-493 night proof (21 Dec): "Link ideas" showed a site rank of 155 in a column headed 0–100, because the domain_intersection
// request did not ask for rank_scale "one_hundred" (DataForSEO's default scale is 0–1000). Every backlinks request whose result is
// shown as a rank must ask for the 0–100 scale.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const FILES = ["desktop/seo-jobs-more.mjs", "desktop/links-more.mjs"];
const RANKED = /\b(BACKLINKS|LINKS_MORE)\.(summary|intersection)\b/;

test("every backlinks summary and intersection request asks for the 0–100 rank scale", () => {
  let seen = 0;
  for (const f of FILES) {
    for (const [i, line] of readFileSync(f, "utf8").split(/\r?\n/).entries()) {
      if (!RANKED.test(line) || !/\.live\(/.test(line)) continue;
      seen++;
      assert.match(line, /rank_scale: "one_hundred"/, `${f}:${i + 1} reads a rank without rank_scale "one_hundred"`);
    }
  }
  assert.ok(seen >= 3, `expected at least 3 ranked requests, found ${seen}`);
});
