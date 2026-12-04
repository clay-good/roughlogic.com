// Federal Bridge Formula, minimum axle spread: value-pin (calc-trucking.js).
//
// computeBridgeFormulaMinSpacing: Bridge Formula B, W = 500 (L N/(N-1) + 12 N + 36), solved for the minimum
//   outer-to-outer spread L that carries a group weight W (23 CFR 658.17). FHWA's Bridge Table lists whole
//   feet and rounds W to the nearest 500 lb; a 5-axle group at 80,000 lb needs 51 ft (FHWA Figure 6). Only the
//   generic sweeps drove it. The formula is authored here from the regulation, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBridgeFormulaMinSpacing as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("80,000 lb on 5 axles -> 51 ft outer-to-outer (FHWA Bridge Table Figure 6)", () => {
  const r = compute({ target_weight_lb: 80000, num_axles: 5 });
  assert.equal(r.min_spacing_ft, 51, "whole-foot row that first carries 80,000 lb");
  assert.ok(near(r.avg_axle_lb, 80000 / 5), "16,000 lb average per axle");
  assert.equal(r.fits_at_zero, false, "the group weight exceeds the bunched 5-axle minimum");
  assert.equal(r.over_interstate_cap, false, "exactly at the 80,000 lb interstate gross cap");
  // Unrounded inverse L = ((W/500) - 12N - 36)(N-1)/N = 51.2 ft, so the whole-foot row is 51.
  assert.ok(((80000 / 500) - 12 * 5 - 36) * (5 - 1) / 5 > 51 && ((80000 / 500) - 12 * 5 - 36) * (5 - 1) / 5 < 52, "unrounded 51.2 ft");
});

test("A light group that already satisfies the formula bunched together needs zero spread", () => {
  // bridgeFormulaW(0, 2) = 500(0 + 24 + 36) = 30,000 lb; a 20,000 lb pair fits at zero.
  const r = compute({ target_weight_lb: 20000, num_axles: 2 });
  assert.equal(r.fits_at_zero, true, "below the 2-axle minimum -> no spread required");
  assert.equal(r.min_spacing_ft, 0);
});

test("A group above 80,000 lb trips the interstate-cap flag", () => {
  const r = compute({ target_weight_lb: 92000, num_axles: 6 });
  assert.equal(r.over_interstate_cap, true, "needs an overweight permit");
});

test("Guards: non-positive weight, fewer than 2 axles", () => {
  assert.ok(compute({ target_weight_lb: 0, num_axles: 5 }).error, "zero weight refused");
  assert.ok(compute({ target_weight_lb: 80000, num_axles: 1 }).error, "single axle is not a group");
});
