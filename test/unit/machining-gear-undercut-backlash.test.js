// Involute gear undercut limit and center-distance backlash: value-pin (calc-machining.js).
//
// computeGearUndercutBacklash: the undercut minimum N_min = 2k / sin^2(phi) (k the addendum coefficient),
//   which reproduces the published 32 / 18 / 12 teeth at 14.5 / 20 / 25 deg; backlash from opening the
//   center distance = 2 x dC x tan(phi), since the flanks separate along the line of action. Only the
//   generic sweeps drove it. Both relations are authored here from involute geometry, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGearUndercutBacklash as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("N_min = 2k/sin^2(phi) reproduces 32 at 14.5 deg, 18 at 20 deg, 12 at 25 deg (k = 1.0)", () => {
  assert.equal(compute({ pressure_angle_deg: 14.5, teeth: 40, addendum_coefficient: 1.0 }).min_teeth, 32);
  assert.equal(compute({ pressure_angle_deg: 20, teeth: 40, addendum_coefficient: 1.0 }).min_teeth, 18);
  assert.equal(compute({ pressure_angle_deg: 25, teeth: 40, addendum_coefficient: 1.0 }).min_teeth, 12);
  const r = compute({ pressure_angle_deg: 20, teeth: 40, addendum_coefficient: 1.0 });
  assert.ok(near(r.min_teeth_exact, 2 * 1.0 / Math.pow(Math.sin(20 * Math.PI / 180), 2)), "2k/sin^2(phi)");
});

test("A 14-tooth 20-deg pinion is undercut (short of 18); 20 teeth clears", () => {
  const under = compute({ pressure_angle_deg: 20, teeth: 14, addendum_coefficient: 1.0, center_distance_change_in: 0.010, diametral_pitch: 10 });
  assert.equal(under.undercut, true);
  assert.equal(under.shortfall, 18 - 14, "short by 4");
  assert.ok(near(under.backlash_in, 2 * 0.010 * Math.tan(20 * Math.PI / 180)), "2 dC tan(phi)");
  assert.ok(near(under.backlash_in, 0.0072794, 1e-6), "~0.00728 in");
  assert.ok(near(under.circular_pitch_in, Math.PI / 10), "pi/Pd");
  const clear = compute({ pressure_angle_deg: 20, teeth: 20, addendum_coefficient: 1.0 });
  assert.equal(clear.undercut, false, "20 >= 18");
});

test("Guards: pressure angle out of range, fractional teeth, non-positive k, negative dC", () => {
  assert.ok(compute({ pressure_angle_deg: 0, teeth: 20, addendum_coefficient: 1.0 }).error, "0 deg refused");
  assert.ok(compute({ pressure_angle_deg: 20, teeth: 20.5, addendum_coefficient: 1.0 }).error, "fractional teeth refused");
  assert.ok(compute({ pressure_angle_deg: 20, teeth: 20, addendum_coefficient: 0 }).error, "zero k refused");
  assert.ok(compute({ pressure_angle_deg: 20, teeth: 20, addendum_coefficient: 1.0, center_distance_change_in: -1 }).error, "negative dC refused");
});
