// Single-plane trial-weight field balance: value-pin (calc-millwright.js).
//
// computeSinglePlaneFieldBalance: effect vector E = T - O (vector subtraction), correction weight =
//   trial weight * |O| / |E|, placed by rotating the trial weight from E toward the direction opposite O.
//   Only the generic sweeps drove it. Values authored from the influence-coefficient method, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSinglePlaneFieldBalance as compute } from "../../calc-millwright.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const D = 180 / Math.PI;

test("6.2 @ 45, 10 g trial @ 0 -> 3.8 @ 160", () => {
  const r = compute({ original_amplitude: 6.2, original_phase_deg: 45, trial_weight_g: 10, trial_weight_angle_deg: 0, trial_amplitude: 3.8, trial_phase_deg: 160 });
  const ox = 6.2 * Math.cos(45 / D), oy = 6.2 * Math.sin(45 / D);
  const tx = 3.8 * Math.cos(160 / D), ty = 3.8 * Math.sin(160 / D);
  const ex = tx - ox, ey = ty - oy;
  const em = Math.hypot(ex, ey);
  assert.ok(near(r.effect_magnitude, em), "|E| = 8.53");
  assert.ok(near(r.correction_weight_g, 10 * 6.2 / em), "correction 7.27 g");
  assert.ok(near(r.influence_coefficient, em / 10), "influence = |E| / trial weight");
  assert.ok(near(r.weight_ratio, (10 * 6.2 / em) / 10), "ratio to trial weight");
});

test("Correction weight scales with the original amplitude for a fixed effect vector", () => {
  const a = compute({ original_amplitude: 6.2, original_phase_deg: 45, trial_weight_g: 10, trial_weight_angle_deg: 0, trial_amplitude: 3.8, trial_phase_deg: 160 });
  const b = compute({ original_amplitude: 12.4, original_phase_deg: 45, trial_weight_g: 10, trial_weight_angle_deg: 0, trial_amplitude: 3.8, trial_phase_deg: 160 });
  // |O| doubled, |E| = |T - O| changed, so compare against the direct formula rather than 2x.
  const ox = 12.4 * Math.cos(45 / D), oy = 12.4 * Math.sin(45 / D);
  const tx = 3.8 * Math.cos(160 / D), ty = 3.8 * Math.sin(160 / D);
  assert.ok(near(b.correction_weight_g, 10 * 12.4 / Math.hypot(tx - ox, ty - oy)));
  assert.ok(b.correction_weight_g !== a.correction_weight_g);
});

test("Guards: a trial that changes nothing, non-positive inputs", () => {
  assert.ok(compute({ original_amplitude: 6.2, original_phase_deg: 45, trial_weight_g: 10, trial_weight_angle_deg: 0, trial_amplitude: 6.2, trial_phase_deg: 45 }).error, "zero effect vector");
  assert.ok(compute({ original_amplitude: 0, trial_weight_g: 10, trial_amplitude: 3.8 }).error, "zero original");
});
