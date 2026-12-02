// ASCE 7 §12.8.6 seismic story drift: value-pin (calc-construction.js).
//
// computeSeismicStoryDrift amplifies the elastic story drift (delta_x =
// Cd*delta_xe/Ie, Eq. 12.8-15) and compares it with the allowable
// delta_a = (drift coefficient)*hsx (Table 12.12-1, commonly 0.020*hsx). The
// story is OK where delta_x <= delta_a. Only the generic bounds sweeps drove it;
// no test pinned the values. These relations are from ASCE 7, not read from the
// calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSeismicStoryDrift } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("delta_x = Cd*delta_xe/Ie, delta_a = ratio*hsx (Eq. 12.8-15)", () => {
  // delta_xe=0.5, Cd=5.5, Ie=1.0, hsx=144 in (12 ft), ratio=0.020.
  const r = computeSeismicStoryDrift({ delta_xe_in: 0.5, cd: 5.5, ie: 1.0, hsx_in: 144, drift_ratio: 0.020 });
  assert.ok(near(r.delta_x, 5.5 * 0.5 / 1.0), "delta_x = 2.75 in");
  assert.ok(near(r.delta_a, 0.020 * 144), "delta_a = 2.88 in");
  assert.ok(near(r.util, 2.75 / 2.88), "util = delta_x/delta_a = 0.955");
  assert.equal(r.ok, true, "2.75 in <= 2.88 in -> OK");
});

test("The importance factor divides the amplified drift", () => {
  const base = computeSeismicStoryDrift({ delta_xe_in: 0.5, cd: 5.5, ie: 1.0, hsx_in: 144, drift_ratio: 0.020 });
  const ie15 = computeSeismicStoryDrift({ delta_xe_in: 0.5, cd: 5.5, ie: 1.5, hsx_in: 144, drift_ratio: 0.020 });
  assert.ok(near(ie15.delta_x, 5.5 * 0.5 / 1.5), "delta_x = Cd*delta_xe/1.5");
  assert.ok(near(ie15.delta_x, base.delta_x / 1.5), "Ie=1.5 shrinks delta_x to 2/3");
  assert.ok(near(ie15.delta_a, base.delta_a), "Ie does not change the allowable");
});

test("The OK flag flips at delta_x = delta_a", () => {
  // Allowable = 0.020*120 = 2.4 in. Make delta_x just over and just under.
  const over = computeSeismicStoryDrift({ delta_xe_in: 0.5, cd: 5.0, ie: 1.0, hsx_in: 120, drift_ratio: 0.020 });
  assert.ok(near(over.delta_x, 2.5), "delta_x = 2.5 in");
  assert.ok(near(over.delta_a, 2.4), "delta_a = 2.4 in");
  assert.equal(over.ok, false, "2.5 in > 2.4 in -> NOT OK");
  assert.ok(over.util > 1, "utilization above 1");
  const under = computeSeismicStoryDrift({ delta_xe_in: 0.4, cd: 5.0, ie: 1.0, hsx_in: 120, drift_ratio: 0.020 });
  assert.ok(near(under.delta_x, 2.0), "delta_x = 2.0 in");
  assert.equal(under.ok, true, "2.0 in <= 2.4 in -> OK");
});

test("A tighter drift coefficient lowers the allowable proportionally", () => {
  const loose = computeSeismicStoryDrift({ delta_xe_in: 0.3, cd: 5.0, ie: 1.0, hsx_in: 120, drift_ratio: 0.020 });
  const tight = computeSeismicStoryDrift({ delta_xe_in: 0.3, cd: 5.0, ie: 1.0, hsx_in: 120, drift_ratio: 0.010 });
  assert.ok(near(tight.delta_a, loose.delta_a / 2), "halving the coefficient halves delta_a");
  assert.ok(near(tight.util, loose.util * 2), "utilization doubles");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeSeismicStoryDrift({ delta_xe_in: 0, cd: 5.5, ie: 1.0, hsx_in: 144, drift_ratio: 0.02 }).error, "zero elastic drift refused");
  assert.ok(computeSeismicStoryDrift({ delta_xe_in: 0.5, cd: 0, ie: 1.0, hsx_in: 144, drift_ratio: 0.02 }).error, "zero Cd refused");
  assert.ok(computeSeismicStoryDrift({ delta_xe_in: 0.5, cd: 5.5, ie: 1.0, hsx_in: 0, drift_ratio: 0.02 }).error, "zero story height refused");
  assert.ok(computeSeismicStoryDrift({ delta_xe_in: 0.5, cd: 5.5, ie: 1.0, hsx_in: 144, drift_ratio: 0 }).error, "zero drift ratio refused");
});
