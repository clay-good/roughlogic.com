// Aircraft station-moment weight and balance (FAA W&B): value-pin (calc-mechanic.js).
//
// computeAircraftWeightBalance:
//   total_weight = sum(station weights) ; total_moment = sum(weight x arm)
//   CG = total_moment / total_weight
//   legal only if weight <= max_gross AND fwd_limit <= CG <= aft_limit
// A load WITHIN gross can still be OUT of CG -- the trap W&B exists to catch.
// Only the generic sweeps drove it. The moment = weight x arm sum and the two-sided envelope
// test are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAircraftWeightBalance } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1500@39 + 340@37 + 180 fuel@48 + 200 bag@95, max 2300, 35-47 in -> CG 44.47, in envelope", () => {
  const r = computeAircraftWeightBalance({ empty_weight_lb: 1500, empty_arm_in: 39, front_weight_lb: 340, front_arm_in: 37, fuel_weight_lb: 180, fuel_arm_in: 48, baggage_weight_lb: 200, baggage_arm_in: 95, max_gross_lb: 2300, fwd_cg_limit_in: 35, aft_cg_limit_in: 47 });
  assert.equal(r.total_weight_lb, 1500 + 340 + 180 + 200, "weight = sum of stations");
  assert.equal(r.total_weight_lb, 2220);
  assert.equal(r.total_moment_inlb, 1500 * 39 + 340 * 37 + 180 * 48 + 200 * 95, "moment = sum(w x arm)");
  assert.equal(r.total_moment_inlb, 98720);
  assert.ok(near(r.cg_in, 98720 / 2220), "CG = moment / weight");
  assert.ok(near(r.cg_in, 44.468468468468465));
  assert.equal(r.over_gross, false);
  assert.equal(r.cg_out, false);
  assert.equal(r.in_envelope, true);
});

test("Within gross but baggage-heavy: CG slides aft of the limit (the W&B trap)", () => {
  const r = computeAircraftWeightBalance({ empty_weight_lb: 1500, empty_arm_in: 39, baggage_weight_lb: 400, baggage_arm_in: 95, max_gross_lb: 2300, fwd_cg_limit_in: 35, aft_cg_limit_in: 47 });
  assert.equal(r.total_weight_lb, 1900);
  assert.ok(near(r.cg_in, 96500 / 1900), "CG 50.8 in");
  assert.equal(r.over_gross, false, "still under max gross");
  assert.equal(r.cg_out, true, "but CG is behind the aft limit");
  assert.equal(r.in_envelope, false, "a legal weight is NOT a legal load");
});

test("Piling on weight trips the over-gross flag", () => {
  const r = computeAircraftWeightBalance({ empty_weight_lb: 1500, empty_arm_in: 39, front_weight_lb: 340, front_arm_in: 37, rear_weight_lb: 340, rear_arm_in: 71, fuel_weight_lb: 180, fuel_arm_in: 48, baggage_weight_lb: 200, baggage_arm_in: 95, max_gross_lb: 2300, fwd_cg_limit_in: 35, aft_cg_limit_in: 47 });
  assert.equal(r.total_weight_lb, 2560);
  assert.equal(r.over_gross, true);
  assert.equal(r.in_envelope, false);
});

test("Guards: forward limit not below aft, a negative station weight, and mixed-sign CG limits", () => {
  assert.ok(computeAircraftWeightBalance({ empty_weight_lb: 1500, empty_arm_in: 39, max_gross_lb: 2300, fwd_cg_limit_in: 47, aft_cg_limit_in: 35 }).error, "fwd >= aft refused");
  assert.ok(computeAircraftWeightBalance({ empty_weight_lb: 1500, empty_arm_in: 39, front_weight_lb: -50, front_arm_in: 37, max_gross_lb: 2300, fwd_cg_limit_in: 35, aft_cg_limit_in: 47 }).error, "negative station weight refused");
  assert.ok(computeAircraftWeightBalance({ empty_weight_lb: 1500, empty_arm_in: 39, max_gross_lb: 2300, fwd_cg_limit_in: -35, aft_cg_limit_in: 47 }).error, "a negative CG limit against positive arms refused");
});
