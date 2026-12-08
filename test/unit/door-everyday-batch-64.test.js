// EVERYDAY QUESTIONS, BATCH 64 (2026-12-08): a hyphen between a number and
// its unit, and a whole area kept out of a box measured "per" something.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: '30-amp', '55-gallon' and '4-inch' keep their units", async () => {
  const dryer = await answerQuery({ query: "what size breaker for a 30-amp dryer" });
  assert.equal(dryer.status, "OK");
  assert.equal(dryer.inputs.load_A, 30);
  const drum = await answerQuery({ query: "how much does a 55-gallon drum of water weigh" });
  assert.equal(drum.status, "OK");
  assert.equal(drum.inputs.gallons, 55);
  const slab = await answerQuery({ query: "how many bags of concrete for a 4-inch slab 10x10" });
  assert.equal(slab.inputs.thickness_in, 4);
});

test("door: a 3-ton heat pump is not 3 cfm", async () => {
  const r = await answerQuery({ query: "cfm for a 3-ton heat pump" });
  assert.notEqual((r.inputs || {}).cfm, 3);
  assert.notEqual((r.inputs || {}).cfm, "3");
});

test("door: a lawn's area is not the area per sprinkler head", async () => {
  const r = await answerQuery({ query: "how many sprinkler heads for a 2000 sq ft lawn" });
  assert.equal((r.inputs || {}).area_per_head, undefined);
});
