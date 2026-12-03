// Worm and worm-wheel geometry: value-pin (calc-machining.js).
//
// computeWormGearGeometry: lead L = axial pitch x starts; lead angle lambda = atan(L/(pi x d_worm));
//   gear ratio = wheel teeth / starts; wheel pitch dia = N x axial pitch / pi; center distance =
//   (d_worm + d_wheel)/2; a lead angle below ~5 deg tends to self-lock. Only the generic sweeps drove it.
//   The worm geometry is authored here from Machinery's Handbook, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWormGearGeometry as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.5 in pitch single-start, 2 in worm, 40-tooth wheel -> 0.5 lead, 4.55 deg, 40:1, 6.37/4.18 in", () => {
  const r = compute({ axial_pitch_in: 0.5, worm_starts: 1, worm_pitch_dia_in: 2, wheel_teeth: 40 });
  assert.ok(near(r.lead_in, 0.5 * 1), "axial pitch x starts");
  assert.ok(near(r.lead_angle_deg, Math.atan(0.5 / (Math.PI * 2)) * 180 / Math.PI), "atan(L/(pi d))");
  assert.ok(near(r.lead_angle_deg, 4.5507, 1e-3), "~4.55 deg");
  assert.equal(r.self_locking, true, "under 5 deg self-locks");
  assert.ok(near(r.gear_ratio, 40 / 1), "wheel teeth / starts = 40");
  assert.ok(near(r.wheel_pitch_dia_in, 40 * 0.5 / Math.PI), "N px / pi = 6.366");
  assert.ok(near(r.center_distance_in, (2 + 40 * 0.5 / Math.PI) / 2), "(d_worm + d_wheel)/2 = 4.183");
});

test("A multi-start (steeper lead angle) worm back-drives; the ratio drops", () => {
  const multi = compute({ axial_pitch_in: 0.5, worm_starts: 4, worm_pitch_dia_in: 2, wheel_teeth: 40 });
  assert.ok(near(multi.gear_ratio, 10), "40 / 4");
  assert.ok(multi.lead_angle_deg > 5, "steeper lead angle");
  assert.equal(multi.self_locking, false, "back-drivable");
});

test("Guards: non-positive pitch/starts/worm dia/teeth, fractional teeth", () => {
  assert.ok(compute({ axial_pitch_in: 0, worm_starts: 1, worm_pitch_dia_in: 2, wheel_teeth: 40 }).error, "zero pitch refused");
  assert.ok(compute({ axial_pitch_in: 0.5, worm_starts: 0, worm_pitch_dia_in: 2, wheel_teeth: 40 }).error, "zero starts refused");
  assert.ok(compute({ axial_pitch_in: 0.5, worm_starts: 1, worm_pitch_dia_in: 0, wheel_teeth: 40 }).error, "zero worm dia refused");
  assert.ok(compute({ axial_pitch_in: 0.5, worm_starts: 1, worm_pitch_dia_in: 2, wheel_teeth: 40.5 }).error, "fractional teeth refused");
});
