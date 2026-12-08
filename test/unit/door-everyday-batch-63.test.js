// EVERYDAY QUESTIONS, BATCH 63 (2026-12-08): a runner-up must be about what
// was asked, a cooling ton before its name, and conductors in a conduit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a runner-up with no word of the question does not answer it", async () => {
  // Brick Veneer Anchor Spacing read the 2000 sq ft completely, but the
  // question is about a generator.
  const r = await answerQuery({ query: "what size generator for a 2000 sq ft house" });
  assert.notEqual(r.id, "brick-veneer-anchor-spacing");
  assert.notEqual(r.status, "OK");
  // The triangle runner-up still answers: "triangle" is in its name.
  const t = await answerQuery({ query: "triangle side a 7 side b 9 angle a 40" });
  assert.equal(t.id, "triangle-ssa");
});

test("door: 'a 2 ton system' fills the Tons box", async () => {
  const r = await answerQuery({ query: "how many cfm for a 2 ton system" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "cfm-per-ton");
  assert.equal(r.inputs.tons, 2);
  const per = await answerQuery({ query: "how many cfm per ton for a 3.5 ton unit" });
  assert.equal(per.id, "cfm-per-ton");
  assert.equal(per.inputs.tons, 3.5);
});

test("door: conductors in a 3/4 EMT reach conduit fill", async () => {
  const r = await answerQuery({ query: "how many conductors in a 3/4 emt conduit" });
  assert.equal(r.id, "conduit-fill");
  assert.deepEqual([r.inputs.conduit, r.inputs.trade_size], ["EMT", "3/4"]);
});
