// "WEIGHT OF 50 2X6 16 FT LONG" REACHES LUMBER WEIGHT (2026-12-08).
//
// - The ranker put rebar first: "2x6" is a digit-led token with no coverage.
//   Beside a weight word a nominal size now also reads as "lumber"; "2x4
//   studs for a 40 ft wall" is not a weight question and is left alone.
// - The dressed-size fill now takes "50 2x6" as 50 pieces, like the nominal one.
// - A stick's size is inches: "4x4 post footing" put 4 in into deck-beam-post's
//   "Joist span / deck depth" as 0.33 ft, because the rewrite says "depth".
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeQuery } from "../../search-discovery.js";
import { queryFill } from "../../query-fill.js";
import { answerQuery } from "../../mcp/catalog.mjs";

test("a nominal size beside a weight word reads as lumber, and only there", () => {
  assert.ok(normalizeQuery("weight of 50 2x6 16 ft long").tokens.includes("lumber"));
  assert.ok(!normalizeQuery("how many 2x4 studs for a 40 ft wall").tokens.includes("lumber"));
});

test("door: 'weight of 50 2x6 16 ft long' fills lumber weight's size, count and length", async () => {
  const r = await answerQuery({ query: "weight of 50 2x6 16 ft long" });
  assert.equal(r.id, "lumber-weight");
  assert.deepEqual([r.inputs.thickness_in, r.inputs.width_in, r.inputs.pieces, r.inputs.length_ft].map(Number), [1.5, 5.5, 50, 16]);
});

test("a lumber size never fills a span in feet", () => {
  const rows = [{ d: "joist_span_ft", l: "Joist span / deck depth", k: "number", u: "ft" }, { d: "beam_span_ft", l: "Beam span / post spacing", k: "number", u: "ft" }];
  assert.deepEqual(queryFill("4x4 post footing", rows).filled, {});
});
