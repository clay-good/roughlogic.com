// Pool heater run time: value-pin (calc-treatment.js).
//
// computePoolHeaterBtu: heat to add Q = gallons x 8.34 lb/gal x dT (Btu, water is ~1 Btu/lb-F);
//   delivered rate = heater input x efficiency; run hours = Q / delivered. Efficiency is a fraction
//   at most 1.0. Only the generic sweeps drove it. The 8.34 pounds-per-gallon and the delivered-rate
//   division are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePoolHeaterBtu } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20,000 gal, +10 F, 400,000 Btu/h gas heater at 0.80 -> 1,668,000 Btu, 5.2125 h", () => {
  const r = computePoolHeaterBtu({ gallons: 20000, dT_F: 10, output: 400000, eff: 0.80 });
  assert.ok(near(r.Q_btu, 20000 * 8.34 * 10), "Q = gal x 8.34 x dT");
  assert.equal(r.Q_btu, 1668000);
  assert.ok(near(r.delivered, 400000 * 0.80), "delivered = input x efficiency");
  assert.ok(near(r.hours, 1668000 / 320000), "hours = Q / delivered");
  assert.ok(near(r.hours, 5.2125));
});

test("A more efficient heater finishes sooner, in inverse proportion", () => {
  const low = computePoolHeaterBtu({ gallons: 20000, dT_F: 10, output: 400000, eff: 0.50 });
  const high = computePoolHeaterBtu({ gallons: 20000, dT_F: 10, output: 400000, eff: 1.0 });
  assert.ok(near(low.hours, high.hours * 2), "half the efficiency, twice the time");
});

test("Guards: non-positive inputs and efficiency over 1.0 refused", () => {
  assert.ok(computePoolHeaterBtu({ gallons: 0, dT_F: 10, output: 400000, eff: 0.80 }).error, "zero volume refused");
  assert.ok(computePoolHeaterBtu({ gallons: 20000, dT_F: 0, output: 400000, eff: 0.80 }).error, "zero rise refused");
  assert.ok(computePoolHeaterBtu({ gallons: 20000, dT_F: 10, output: 400000, eff: 2.5 }).error, "efficiency over 1 refused");
});
