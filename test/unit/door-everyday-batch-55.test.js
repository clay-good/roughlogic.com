// EVERYDAY QUESTIONS, BATCH 55 (2026-12-08): mortar by the brick or block
// count, and a slab written as three numbers with the thickness in inches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: mortar for N bricks or blocks fills the count and the unit kind", async () => {
  const brick = await answerQuery({ query: "how much mortar for 500 bricks" });
  assert.equal(brick.status, "OK");
  assert.equal(brick.id, "mortar-mix");
  assert.equal(brick.inputs.unit_count, 500);
  assert.equal(brick.inputs.unit_kind, "brick");
  const block = await answerQuery({ query: "how much mortar for 200 blocks" });
  assert.equal(block.id, "mortar-mix");
  assert.equal(block.inputs.unit_kind, "cmu_8");
});

test("door: a 10x10x4 inch slab is 10 by 10 feet, 4 inches thick", async () => {
  const r = await answerQuery({ query: "how many cubic yards in a 10x10x4 inch slab" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "concrete");
  assert.equal(r.inputs.length_ft, 10);
  assert.equal(r.inputs.width_ft, 10);
  assert.equal(r.inputs.thickness_in, 4);
});
