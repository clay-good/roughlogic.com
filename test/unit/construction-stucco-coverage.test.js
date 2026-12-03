// Stucco bag coverage (three-coat plaster): value-pin (calc-construction.js).
//
// computeStuccoCoverage counts plaster bags from the plastered area and the total
// coat thickness: raw bags = area x thickness / bag yield x (1 + waste/100), rounded
// up. The defaults are a 7/8 in three-coat system (3/8 scratch + 3/8 brown + 1/8
// finish over metal lath), a 10.1 square-foot-inch bag yield, and 10% waste. Only
// the generic sweeps drove it. The bag-count formula and the 7/8 in three-coat
// thickness are authored here from the coverage identity and ASTM C926, not read
// from the code. (raw_bags is checked directly to defeat ceil rounding.)

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStuccoCoverage } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Raw bags = area x thickness / yield x (1 + waste/100)", () => {
  const r = computeStuccoCoverage({ area_sf: 1000, total_thickness_in: 0.875, bag_yield_sf_in: 10.1, waste_pct: 10 });
  assert.ok(near(r.raw_bags, 1000 * 0.875 / 10.1 * 1.1), "the full coverage expression");
  assert.ok(near(r.raw_bags, 95.2970297029703), "~95.3 bags before rounding");
});

test("Bags round the raw count up", () => {
  const r = computeStuccoCoverage({ area_sf: 1000, total_thickness_in: 0.875, bag_yield_sf_in: 10.1, waste_pct: 10 });
  assert.equal(r.bags, Math.ceil(95.2970297029703), "ceil(95.3) = 96 bags");
  assert.equal(r.bags, 96, "96 bags");
});

test("The defaults are 7/8 in three-coat, a 10.1 sf-in yield, and 10% waste", () => {
  const def = computeStuccoCoverage({ area_sf: 1000 });
  const explicit = computeStuccoCoverage({ area_sf: 1000, total_thickness_in: 0.875, bag_yield_sf_in: 10.1, waste_pct: 10 });
  assert.ok(near(def.raw_bags, explicit.raw_bags), "omitting thickness/yield/waste uses the defaults");
  assert.ok(near(def.raw_bags, 1000 * 0.875 / 10.1 * 1.1), "exactly 0.875 / 10.1 / 10%");
});

test("Raw bags scale with area and thickness, and inversely with yield", () => {
  const base = computeStuccoCoverage({ area_sf: 1000, total_thickness_in: 0.875, bag_yield_sf_in: 10.1, waste_pct: 0 });
  const dblArea = computeStuccoCoverage({ area_sf: 2000, total_thickness_in: 0.875, bag_yield_sf_in: 10.1, waste_pct: 0 });
  const dblThick = computeStuccoCoverage({ area_sf: 1000, total_thickness_in: 1.75, bag_yield_sf_in: 10.1, waste_pct: 0 });
  const dblYield = computeStuccoCoverage({ area_sf: 1000, total_thickness_in: 0.875, bag_yield_sf_in: 20.2, waste_pct: 0 });
  assert.ok(near(dblArea.raw_bags, 2 * base.raw_bags), "double area doubles the bags");
  assert.ok(near(dblThick.raw_bags, 2 * base.raw_bags), "double thickness doubles the bags");
  assert.ok(near(dblYield.raw_bags, base.raw_bags / 2), "double yield halves the bags");
});

test("The 10% waste multiplies the raw count by exactly 1.1", () => {
  const noWaste = computeStuccoCoverage({ area_sf: 1000, total_thickness_in: 0.875, bag_yield_sf_in: 10.1, waste_pct: 0 });
  const withWaste = computeStuccoCoverage({ area_sf: 1000, total_thickness_in: 0.875, bag_yield_sf_in: 10.1, waste_pct: 10 });
  assert.ok(near(withWaste.raw_bags / noWaste.raw_bags, 1.1), "10% waste = x1.1");
});

test("Non-positive inputs and negative waste are refused", () => {
  assert.ok(computeStuccoCoverage({ area_sf: 0 }).error, "zero area refused");
  assert.ok(computeStuccoCoverage({ area_sf: 1000, total_thickness_in: 0 }).error, "zero thickness refused");
  assert.ok(computeStuccoCoverage({ area_sf: 1000, bag_yield_sf_in: 0 }).error, "zero yield refused");
  assert.ok(computeStuccoCoverage({ area_sf: 1000, waste_pct: -5 }).error, "negative waste refused");
});
