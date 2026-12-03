// Energy-method impact (amplification) factor: value-pin (calc-mechanic.js).
//
// computeImpactLoadFactor is the elastic energy-method factor (Roark):
//   n = 1 + sqrt(1 + 2h/delta_st) ; peak force = n W ; peak deflection = n delta_st
//   at h = 0 (released while just touching) n = 2 exactly.
// Only the generic sweeps drove it. The 1 + sqrt(1 + 2h/dst) factor is authored here,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeImpactLoadFactor } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 lb dropped 2 in onto a member that gives 0.10 in -> 7.40x, 7403 lbf", () => {
  const r = computeImpactLoadFactor({ weight_lb: 1000, drop_height_in: 2, static_deflection_in: 0.10 });
  assert.ok(near(r.impact_factor, 1 + Math.sqrt(1 + 2 * 2 / 0.10)), "n = 1 + sqrt(1 + 2h/dst)");
  assert.ok(near(r.impact_factor, 7.4031242374328485));
  assert.ok(near(r.impact_force_lbf, r.impact_factor * 1000), "peak force = n W");
  assert.ok(near(r.impact_deflection_in, r.impact_factor * 0.10), "peak deflection = n dst");
});

test("A load released while just touching (h = 0) is exactly a factor of 2", () => {
  const r = computeImpactLoadFactor({ weight_lb: 1000, drop_height_in: 0, static_deflection_in: 0.10 });
  assert.equal(r.impact_factor, 2, "suddenly-applied-but-not-dropped doubles the static load");
});

test("A stiffer catch (smaller static deflection) makes even a small drop brutal", () => {
  const soft = computeImpactLoadFactor({ weight_lb: 1000, drop_height_in: 2, static_deflection_in: 0.50 });
  const stiff = computeImpactLoadFactor({ weight_lb: 1000, drop_height_in: 2, static_deflection_in: 0.02 });
  assert.ok(stiff.impact_factor > soft.impact_factor, "the stiff catch amplifies the same drop far more");
  assert.ok(near(stiff.impact_factor, 1 + Math.sqrt(1 + 2 * 2 / 0.02)));
});

test("Guards: non-positive weight/deflection and a negative drop are refused", () => {
  assert.ok(computeImpactLoadFactor({ weight_lb: 0, drop_height_in: 2, static_deflection_in: 0.1 }).error, "zero weight refused");
  assert.ok(computeImpactLoadFactor({ weight_lb: 1000, drop_height_in: -1, static_deflection_in: 0.1 }).error, "negative drop refused");
  assert.ok(computeImpactLoadFactor({ weight_lb: 1000, drop_height_in: 2, static_deflection_in: 0 }).error, "zero static deflection refused");
});
