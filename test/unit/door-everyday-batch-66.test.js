// EVERYDAY QUESTIONS, BATCH 66 (2026-12-08): from-and-to values into Current
// and Target boxes, a target alone, a noun after a weight, and ceiling tiles.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: salt from 2500 to 3200 ppm fills current and target, not the pool", async () => {
  const r = await answerQuery({ query: "how much salt to raise a 20000 gallon pool from 2500 to 3200 ppm" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "pool-salt-dose");
  assert.deepEqual([r.inputs.gallons, r.inputs.current_salt_ppm, r.inputs.target_salt_ppm], [20000, 2500, 3200]);
  const cya = await answerQuery({ query: "how much cya to raise a 15000 gallon pool from 20 to 50 ppm" });
  assert.deepEqual([cya.inputs.gallons, cya.inputs.current_cya_ppm, cya.inputs.target_cya_ppm], [15000, 20, 50]);
});

test("door: 'to 3200 ppm' alone is the target", async () => {
  const r = await answerQuery({ query: "how much salt for a 40000 gallon pool to 3200 ppm" });
  assert.equal(r.status, "OK");
  assert.equal(r.inputs.target_salt_ppm, 3200);
});

test("door: 'a 7000 lb trailer' is the trailer's weight", async () => {
  const r = await answerQuery({ query: "what is the towing capacity needed for a 7000 lb trailer" });
  assert.equal(r.id, "tow-payload-check");
  assert.equal(r.inputs.trailer_weight_lb, 7000);
});

test("door: ceiling tiles for a 20x30 room cover 600 sq ft", async () => {
  const r = await answerQuery({ query: "how many ceiling tiles for a 20x30 room" });
  assert.equal(Number(r.inputs.area_ft2), 600);
});
