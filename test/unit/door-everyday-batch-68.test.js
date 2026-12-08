// EVERYDAY QUESTIONS, BATCH 68 (2026-12-08): wire for an amp circuit, an
// inverter for one appliance, and a whole volume kept out of a bag's yield.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: 'what size wire for a 50 amp circuit' reads the ampacity, not a voltage-drop run", async () => {
  const r = await answerQuery({ query: "what size wire for a 50 amp circuit" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "conductor-size-for-amps");
  assert.equal(r.inputs.load_a, 50);
});

test("door: an inverter for a 1000 watt microwave takes it as the running load", async () => {
  const r = await answerQuery({ query: "what size inverter to run a 1000 watt microwave" });
  assert.equal(r.id, "inverter-sizing");
  assert.equal(r.inputs.running_load_w, 1000);
  assert.ok(!("largest_starting_w" in r.inputs) || r.inputs.largest_starting_w !== 1000);
});

test("door: a cubic yard is never read as one bag's yield", async () => {
  const r = await answerQuery({ query: "how many 40 lb bags of concrete for 1 cubic yard" });
  assert.ok(!r.inputs || r.inputs.bag_yield_ft3 !== 27, JSON.stringify(r.inputs));
});
