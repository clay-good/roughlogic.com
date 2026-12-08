// EVERYDAY QUESTIONS, BATCH 58 (2026-12-08): a post's nominal size is not a
// measure, and a curated phrase still matches with the post count inside it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { queryFill } from "../../query-fill.js";

test("fill: '6x6 posts' fills no picket width or hole depth", () => {
  const fence = [
    { d: "length_ft", l: "Fence run", k: "number", u: "ft", r: 1 },
    { d: "picket_width_in", l: "Picket width", k: "number", u: "in", r: 1, n: 0 },
  ];
  assert.deepEqual(queryFill("how many 6x6 posts for a 40 ft fence", fence).filled, { length_ft: "40" });
});

test("door: bags of concrete for 10 6x6 posts reach the post-hole calculator", async () => {
  for (const q of ["how many bags of concrete for 10 6x6 posts", "how many bags of concrete for 10 4x4 fence posts"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "post-hole-concrete", q);
    assert.equal(Number(r.inputs.num_posts), 10, q);
    assert.equal(r.inputs.hole_depth_in, undefined, q);
  }
});
