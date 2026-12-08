// EVERYDAY QUESTIONS, BATCH 49 (2026-12-08): a hole to fill, a fence by its
// length, a rate in cents into a $/kWh box, a month's kWh into an annual box,
// and a room's drywall from its ceiling height.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a hole's plan sides are its area, and density stays optional", async () => {
  const r = await answerQuery({ query: "how many yards of dirt to fill a 10x10 hole 2 feet deep" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "mulch-topsoil-volume");
  assert.deepEqual([r.inputs.area_ft2, r.inputs.depth_in].map(Number), [100, 24]);
  // 100 ft² x 2 ft / 27 = 7.41 yd³; no density, no tons.
  assert.ok(Math.abs(r.result.yd3 - 200 / 27) < 1e-9);
  assert.equal(r.result.tons, null);
});

test("door: a fence by its length", async () => {
  const r = await answerQuery({ query: "how many pickets for a 100 ft fence" });
  assert.equal(r.id, "fence-estimate");
  assert.equal(Number(r.inputs.length_ft), 100);
});

test("door: cents into a $/kWh box, and a month's use into an annual box", async () => {
  const ev = await answerQuery({ query: "how much does it cost to charge a tesla 75 kwh at 14 cents" });
  assert.equal(ev.status, "OK");
  assert.equal(ev.id, "ev-charge-cost");
  assert.equal(Number(ev.inputs.electricity_rate), 0.14);
  const pv = await answerQuery({ query: "how many solar panels to power a house using 900 kwh a month" });
  assert.equal(pv.status, "OK");
  assert.equal(pv.id, "pv-array-sizing");
  assert.equal(Number(pv.inputs.target_annual_kwh), 10800);
});

test("door: drywall for a room from its ceiling height", async () => {
  const r = await answerQuery({ query: "how many square feet of drywall for a 12x12 room with 8 ft ceilings" });
  assert.equal(r.id, "drywall");
  // Walls 4 x 12 x 8 = 384 plus the 144 ft² ceiling.
  assert.equal(r.result.total_ft2, 528);
});
