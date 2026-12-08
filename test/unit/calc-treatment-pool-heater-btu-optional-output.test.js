// "How many Btu to raise 40 gallons of water 70 degrees" is the energy line
// alone: gallons x 8.34 x rise. The tile refused it outright until 2026-12-08,
// because it demanded a heater nameplate rating first -- a figure that buys
// only the heat-up time, and one the asker usually does not have. The rating is
// now optional: the energy still comes back, and the time says what is missing.
//
// This is the error-guarded cousin of the money-rate family in
// test/unit/optional-money-rate.test.js: there a blank rate printed a $0, here
// a blank rating refused the whole answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computePoolHeaterBtu } from "../../calc-treatment.js";
import { answerQuery } from "../../mcp/catalog.mjs";

test("the heat-up energy answers with no heater rating", () => {
  const r = computePoolHeaterBtu({ gallons: 40, dT_F: 70 });
  assert.equal(r.error, undefined);
  // 40 gal x 8.34 lb/gal x 70 F = 23,352 Btu
  assert.ok(Math.abs(r.Q_btu - 23352) < 1, `Q_btu was ${r.Q_btu}`);
  assert.equal(r.delivered, null, "with no rating there is no delivered rate");
  assert.equal(r.hours, null, "with no rating there is no heat-up time");
});

test("a rating still gives the heat-up time", () => {
  const r = computePoolHeaterBtu({ gallons: 20000, dT_F: 10, output: 400000, eff: 0.8 });
  assert.equal(r.error, undefined);
  assert.ok(Math.abs(r.delivered - 320000) < 1, `delivered was ${r.delivered}`);
  // 20,000 x 8.34 x 10 = 1,668,000 Btu over 320,000 Btu/h = 5.2 h
  assert.ok(Math.abs(r.hours - 5.2125) < 0.01, `hours was ${r.hours}`);
});

test("the door answers the energy question without a heater", async () => {
  const r = await answerQuery({ query: "how many btu to raise 40 gallons of water 70 degrees" });
  assert.equal(r.status, "OK", JSON.stringify(r).slice(0, 200));
  assert.equal(r.id, "pool-heater-btu");
  const printed = r.outputs.map((o) => o.display).join(" | ");
  assert.match(printed, /23,352 Btu/);
  assert.match(printed, /enter the heater input/);
});
