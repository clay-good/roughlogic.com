// Floor walking vibration (AISC Design Guide 11 criterion): value-pin (calc-steel.js).
//
// computeSteelFloorVibration: peak acceleration ratio ap/g = P0 exp(-0.35 fn) / (beta W); pass when ap/g <=
//   the occupancy limit (0.005 office). The criterion is written for 3-9 Hz floors. Only the generic sweeps
//   drove it. The relation is authored here from DG11, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelFloorVibration as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 Hz, 80,000 lb panel, 3% damping, P0 65 lb -> ap/g 0.00471, passes the 0.005 office limit", () => {
  const r = compute({ natural_freq_hz: 5, effective_wt_lb: 80000, damping_ratio: 0.03, walker_force_lb: 65, limit_ratio: 0.005 });
  assert.ok(near(r.ap_over_g, 65 * Math.exp(-0.35 * 5) / (0.03 * 80000)), "P0 e^(-0.35 fn)/(beta W)");
  assert.equal(r.pass, true, "0.00471 <= 0.005");
  assert.equal(r.in_range, true, "5 Hz is within 3-9 Hz");
});

test("A lighter panel responds more and fails the same limit", () => {
  const r = compute({ natural_freq_hz: 5, effective_wt_lb: 50000, damping_ratio: 0.03, walker_force_lb: 65, limit_ratio: 0.005 });
  assert.ok(near(r.ap_over_g, 65 * Math.exp(-0.35 * 5) / (0.03 * 50000)), "0.00753");
  assert.equal(r.pass, false, "exceeds 0.005");
});

test("Outside 3-9 Hz the criterion is flagged as not a valid check", () => {
  const r = compute({ natural_freq_hz: 12, effective_wt_lb: 80000, damping_ratio: 0.03 });
  assert.equal(r.in_range, false, "12 Hz out of range");
  assert.ok(r.range_caution.length > 0, "a caution is returned");
});

test("Guards: non-positive frequency/weight, damping out of (0,1)", () => {
  assert.ok(compute({ natural_freq_hz: 0, effective_wt_lb: 80000 }).error, "zero frequency refused");
  assert.ok(compute({ natural_freq_hz: 5, effective_wt_lb: 80000, damping_ratio: 1.5 }).error, "damping>1 refused");
});
