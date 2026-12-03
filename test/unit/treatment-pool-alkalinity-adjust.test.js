// Pool total-alkalinity adjustment: value-pin (calc-treatment.js).
//
// computePoolAlkalinityAdjust: to raise TA, sodium bicarbonate lb = 1.5 x (gallons/10,000) x (delta/10)
//   (1.5 lb per 10,000 gal raises TA ~10 ppm); to lower, muriatic acid fl oz = 25 x (gal/10,000) x
//   (|delta|/10). Only the generic sweeps drove it. The per-10,000-gal / per-10-ppm dosing is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePoolAlkalinityAdjust } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Raise 80 -> 100 ppm in 20,000 gal needs 6 lb sodium bicarbonate", () => {
  const r = computePoolAlkalinityAdjust({ gallons: 20000, current_ta_ppm: 80, target_ta_ppm: 100 });
  assert.equal(r.action, "raise");
  assert.equal(r.delta_ppm, 20);
  assert.ok(near(r.bicarb_lb, 1.5 * (20000 / 10000) * (20 / 10)), "1.5 lb / 10k gal / 10 ppm");
  assert.equal(r.bicarb_lb, 6);
  assert.equal(r.acid_floz, null);
});

test("Lower 120 -> 100 ppm in 20,000 gal needs 100 fl oz muriatic acid", () => {
  const r = computePoolAlkalinityAdjust({ gallons: 20000, current_ta_ppm: 120, target_ta_ppm: 100 });
  assert.equal(r.action, "lower");
  assert.ok(near(r.acid_floz, 25 * (20000 / 10000) * (20 / 10)), "25 fl oz / 10k gal / 10 ppm");
  assert.equal(r.acid_floz, 100);
  assert.equal(r.bicarb_lb, null);
});

test("At target the action is none; negative readings and zero volume refused", () => {
  assert.equal(computePoolAlkalinityAdjust({ gallons: 20000, current_ta_ppm: 90, target_ta_ppm: 90 }).action, "none");
  assert.ok(computePoolAlkalinityAdjust({ gallons: 0, current_ta_ppm: 80, target_ta_ppm: 100 }).error, "zero volume refused");
  assert.ok(computePoolAlkalinityAdjust({ gallons: 20000, current_ta_ppm: -1, target_ta_ppm: 100 }).error, "negative reading refused");
});
