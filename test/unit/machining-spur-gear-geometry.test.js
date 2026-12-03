// Spur gear tooth geometry (diametral-pitch system): value-pin (calc-machining.js).
//
// computeSpurGearGeometry: 20-deg full-depth involute proportions from the diametral pitch Pd -- pitch
//   dia = N/Pd, outside = (N+2)/Pd, addendum = 1/Pd, dedendum = 1.25/Pd, whole depth = 2.25/Pd, root =
//   (N-2.5)/Pd, and a mating pair's center distance = (N1+N2)/(2 Pd). Only the generic sweeps drove it.
//   The AGMA proportions are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpurGearGeometry as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Pd 10, 40 teeth, 20-tooth mate -> pitch 4.0, OD 4.2, add 0.1, ded 0.125, root 3.75, center 3.0", () => {
  const r = compute({ diametral_pitch: 10, teeth: 40, mating_teeth: 20 });
  assert.ok(near(r.pitch_dia_in, 40 / 10), "N/Pd");
  assert.ok(near(r.outside_dia_in, (40 + 2) / 10), "(N+2)/Pd");
  assert.ok(near(r.addendum_in, 1 / 10), "1/Pd");
  assert.ok(near(r.dedendum_in, 1.25 / 10), "1.25/Pd");
  assert.ok(near(r.whole_depth_in, 2.25 / 10), "2.25/Pd");
  assert.ok(near(r.root_dia_in, (40 - 2.5) / 10), "(N-2.5)/Pd = 3.75");
  assert.ok(near(r.center_dist_in, (40 + 20) / (2 * 10)), "(N1+N2)/(2 Pd) = 3.0");
});

test("With no mate the center distance is null", () => {
  const r = compute({ diametral_pitch: 10, teeth: 40, mating_teeth: 0 });
  assert.equal(r.center_dist_in, null, "no mate -> no center distance");
});

test("Guards: tooth counts are whole numbers of 5+, Pd positive", () => {
  assert.ok(compute({ diametral_pitch: 10, teeth: 4, mating_teeth: 0 }).error, "4 teeth refused");
  assert.ok(compute({ diametral_pitch: 10, teeth: 40.5, mating_teeth: 0 }).error, "fractional teeth refused");
  assert.ok(compute({ diametral_pitch: 0, teeth: 40, mating_teeth: 0 }).error, "zero Pd refused");
});
