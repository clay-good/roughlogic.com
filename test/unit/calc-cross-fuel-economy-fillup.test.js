// spec-v2025 fuel-economy-fillup, authored from the unit definitions, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeFuelEconomyFillup } from "../../calc-cross.js";

test("fuel-economy-fillup: miles over gallons, and the L/100 km reciprocal", () => {
  const r = computeFuelEconomyFillup({ miles: 300, gallons: 12 });
  assert.equal(r.mpg, 25);
  // 25 mpg: 12 gal x 3.785411784 L over 300 mi x 1.609344 km = 9.4086 L per 100 km.
  assert.ok(Math.abs(r.l_per_100km - 12 * 3.785411784 / (300 * 1.609344) * 100) < 1e-12);
  // The two metric figures are reciprocals: L/100 km x km/L = 100.
  assert.ok(Math.abs(r.l_per_100km * r.km_per_l - 100) < 1e-9);
  // 23.5 mpg is the familiar 10 L/100 km.
  assert.ok(Math.abs(computeFuelEconomyFillup({ miles: 235.2145833, gallons: 10 }).l_per_100km - 10) < 1e-6);
});

test("fuel-economy-fillup: cost only with a price, and the tank's cost is gallons x price", () => {
  assert.equal(computeFuelEconomyFillup({ miles: 300, gallons: 12 }).fuel_cost, null);
  const p = computeFuelEconomyFillup({ miles: 350, gallons: 10, price_per_gallon: 3.5 });
  assert.equal(p.fuel_cost, 35);
  assert.ok(Math.abs(p.cost_per_mile * 350 - 35) < 1e-9);
});
