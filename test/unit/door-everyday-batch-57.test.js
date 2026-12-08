// EVERYDAY QUESTIONS, BATCH 57 (2026-12-08): a fuel price "a gallon", a
// sandbox written after its size, a raise or tip on a dollar amount, and
// watts from volts and amps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: '$3.50 a gallon' is the fuel price per gallon", async () => {
  const r = await answerQuery({ query: "how much does it cost to drive 300 miles at 25 mpg and $3.50 a gallon" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "mileage-cost");
  assert.equal(r.inputs.fuel_price_per_gallon, 3.5);
  assert.equal(r.inputs.round_trip_miles, 300);
});

test("door: 'a sandbox 6x6 by 1 foot' is 36 sq ft, 12 in deep, not lumber", async () => {
  const r = await answerQuery({ query: "how many 50 lb bags of sand for a sandbox 6x6 by 1 foot" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "mulch-topsoil-volume");
  assert.equal(r.inputs.area_ft2, 36);
  assert.equal(r.inputs.depth_in, 12);
});

test("door: a raise or a tip on a dollar amount is a percent of it", async () => {
  const raise = await answerQuery({ query: "how much is a 3% raise on $60,000" });
  assert.equal(raise.id, "percent-of");
  assert.deepEqual([raise.inputs.percent, raise.inputs.number], [3, 60000]);
  const tip = await answerQuery({ query: "what is a 20% tip on $85" });
  assert.deepEqual([tip.inputs.percent, tip.inputs.number], [20, 85]);
});

test("door: watts from a 12 v, 10 amp load reaches Ohm's law", async () => {
  const r = await answerQuery({ query: "how many watts does a 12v 10 amp load draw" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "ohms-law");
  assert.equal(r.result.P, 120);
});
