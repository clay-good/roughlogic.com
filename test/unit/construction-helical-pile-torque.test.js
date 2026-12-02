// Helical-pile torque-to-capacity (ICC-ES AC358): value-pin (calc-construction.js).
//
// computeHelicalPileTorque is the inverse of the torque-to-capacity correlation
// ultimate = Kt * torque, allowable = ultimate / FS: from a target capacity it
// returns the field-acceptance torque = (allowable * FS) / Kt = ultimate / Kt. Kt is
// the ICC-ES AC358 shaft factor (10 for 1.5/1.75 in square, 9 for 2-7/8 in round, 7
// for 3-1/2 in round). Only the generic bounds sweeps drove it; no test pinned the
// values. The Kt values are the AC358 figures (not read from the code), and the
// torque is round-tripped through the forward computeHelicalPile.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHelicalPileTorque, computeHelicalPile } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Example: 25,000 lb allowable on a 1.5 in square shaft needs 5,000 ft-lb", () => {
  const r = computeHelicalPileTorque({ shaft: "1.5_inch_solid", target_capacity_lb: 25000, capacity_basis: "allowable", factor_of_safety: 2 });
  assert.equal(r.Kt, 10, "AC358 Kt = 10 for a 1.5 in square shaft");
  assert.ok(near(r.ultimate_lb, 25000 * 2), "ultimate = allowable * FS = 50,000 lb");
  assert.ok(near(r.torque_ft_lb, 50000 / 10), "torque = ultimate / Kt = 5,000 ft-lb");
});

test("Round-trip: that torque drives the forward correlation back to 25,000 lb allowable", () => {
  const r = computeHelicalPileTorque({ shaft: "1.5_inch_solid", target_capacity_lb: 25000, capacity_basis: "allowable", factor_of_safety: 2 });
  const fwd = computeHelicalPile({ shaft: "1.5_inch_solid", torque_ft_lb: r.torque_ft_lb, factor_of_safety: 2 });
  assert.ok(near(fwd.allowable_lb, 25000), "forward allowable = the target");
  assert.ok(near(fwd.ultimate_lb, r.ultimate_lb), "forward ultimate = the inverse ultimate");
});

test("The ICC-ES AC358 Kt factors fall with larger shafts", () => {
  const kt = (shaft) => computeHelicalPileTorque({ shaft, target_capacity_lb: 10000, capacity_basis: "ultimate", factor_of_safety: 2 }).Kt;
  assert.equal(kt("1.5_inch_solid"), 10, "1.5 in square -> 10");
  assert.equal(kt("1.75_inch_solid"), 10, "1.75 in square -> 10");
  assert.equal(kt("2.875_inch_pipe"), 9, "2-7/8 in round -> 9");
  assert.equal(kt("3.5_inch_pipe"), 7, "3-1/2 in round -> 7");
});

test("An ultimate-basis target skips the factor of safety", () => {
  const r = computeHelicalPileTorque({ shaft: "1.5_inch_solid", target_capacity_lb: 50000, capacity_basis: "ultimate", factor_of_safety: 2 });
  assert.ok(near(r.ultimate_lb, 50000), "ultimate basis uses the capacity directly");
  assert.ok(near(r.torque_ft_lb, 50000 / 10), "torque = 5,000 ft-lb, FS not applied");
});

test("Torque scales with target and FS, and inversely with Kt", () => {
  const base = computeHelicalPileTorque({ shaft: "1.5_inch_solid", target_capacity_lb: 25000, capacity_basis: "allowable", factor_of_safety: 2 }).torque_ft_lb;
  assert.ok(near(computeHelicalPileTorque({ shaft: "1.5_inch_solid", target_capacity_lb: 50000, capacity_basis: "allowable", factor_of_safety: 2 }).torque_ft_lb, 2 * base), "double target -> double torque");
  assert.ok(near(computeHelicalPileTorque({ shaft: "1.5_inch_solid", target_capacity_lb: 25000, capacity_basis: "allowable", factor_of_safety: 3 }).torque_ft_lb, 1.5 * base), "FS 2->3 -> 1.5x torque");
  // a 3.5 in shaft (Kt 7) needs more torque for the same ultimate than the Kt-10 shaft
  const big = computeHelicalPileTorque({ shaft: "3.5_inch_pipe", target_capacity_lb: 25000, capacity_basis: "allowable", factor_of_safety: 2 }).torque_ft_lb;
  assert.ok(near(big, 50000 / 7), "Kt 7 -> 50,000/7 ft-lb");
  assert.ok(big > base, "lower Kt needs more torque");
});

test("Unknown shaft, non-positive capacity, FS < 1, and a bad basis are refused", () => {
  assert.ok(computeHelicalPileTorque({ shaft: "9_inch", target_capacity_lb: 25000, capacity_basis: "allowable", factor_of_safety: 2 }).error, "unknown shaft refused");
  assert.ok(computeHelicalPileTorque({ shaft: "1.5_inch_solid", target_capacity_lb: 0, capacity_basis: "allowable", factor_of_safety: 2 }).error, "zero capacity refused");
  assert.ok(computeHelicalPileTorque({ shaft: "1.5_inch_solid", target_capacity_lb: 25000, capacity_basis: "allowable", factor_of_safety: 0.5 }).error, "FS < 1 refused");
  assert.ok(computeHelicalPileTorque({ shaft: "1.5_inch_solid", target_capacity_lb: 25000, capacity_basis: "mean", factor_of_safety: 2 }).error, "bad basis refused");
});
