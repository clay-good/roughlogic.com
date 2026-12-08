// "HOW LONG WILL A 7500 WATT GENERATOR RUN ON 5 GALLONS" (2026-12-08): a
// generator's run time on a tank reaches Generator Fuel Runtime, and a burn
// rate written "gallons an hour" is a gph rate, never the tank's size.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a generator's run time on a tank, with its burn rate in words", async () => {
  const r = await answerQuery({ query: "5 gallon tank at 0.75 gallons an hour generator runtime" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "generator-fuel-runtime");
  assert.deepEqual([r.inputs.tank_capacity_gal, r.inputs.consumption_gph].map(Number), [5, 0.75]);
  // Without a burn rate the tank is read and the rate is asked for.
  const ask = await answerQuery({ query: "how long will a 7500 watt generator run on 5 gallons" });
  assert.equal(ask.id, "generator-fuel-runtime");
  assert.equal(Number(ask.inputs.tank_capacity_gal), 5);
  assert.ok(ask.missing.some((m) => m.key === "consumption_gph"));
});
