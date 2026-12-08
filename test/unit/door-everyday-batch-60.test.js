// EVERYDAY QUESTIONS, BATCH 60 (2026-12-08): a ranked runner-up that reads
// every number takes over from a first pick that could not, and only then.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: two sides and a non-included angle reach the SSA solver", async () => {
  const r = await answerQuery({ query: "triangle side a 7 side b 9 angle a 40" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "triangle-ssa");
  assert.deepEqual([r.inputs.side_a, r.inputs.side_b, r.inputs.angle_a_deg], [7, 9, 40]);
});

test("door: a runner-up may not spend one number on two boxes", async () => {
  // "12 awg" is a wire size, not also a 12 V low-voltage system: the
  // voltage-drop tile stays and asks for its voltage.
  const r = await answerQuery({ query: "what is the voltage drop on 12 awg wire 100 feet 15 amps" });
  assert.equal(r.id, "voltage-drop");
  assert.equal(r.status, "MISSING_INPUTS");
});
