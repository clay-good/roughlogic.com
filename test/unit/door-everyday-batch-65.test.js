// EVERYDAY QUESTIONS, BATCH 65 (2026-12-08): "3-phase" in the words a phase
// dropdown uses, kW beside a phase word, and an unread kW that once let the
// door answer from the default wattage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: 3-phase amps for 50 kW at 480 V", async () => {
  const r = await answerQuery({ query: "how many 3-phase amps for 50 kw at 480 volts" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "amps-watts-kva");
  assert.deepEqual([r.inputs.phase, r.inputs.volts, r.inputs.watts], ["three", 480, 50000]);
});

test("door: '10 kw single phase' reads the 10 kW, not the 5,000 W default", async () => {
  const r = await answerQuery({ query: "how many amps is 10 kw single phase at 240 volts" });
  assert.equal(r.status, "OK");
  assert.equal(r.inputs.watts, 10000);
  assert.ok(Math.abs(r.result.amps - 10000 / 240) < 1e-9);
});

test("door: 1-phase reads as single", async () => {
  const r = await answerQuery({ query: "how many 1-phase amps for 5000 watts at 240 volts" });
  assert.equal(r.inputs.phase, "single");
});
