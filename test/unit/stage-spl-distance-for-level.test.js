// Distance at which SPL falls to a target level: value-pin (calc-stage.js).
//
// computeSPLDistanceForLevel: inverse of L2 = L1 - 20 log10(d2/d1) + mode_factor + 10 log10(N), so
//   d2 = d1 x 10^((L1 + mode_factor + 10 log10(N) - L2)/20); free field factor 0, hemispherical +3,
//   indoors +6; every doubling of distance drops free-field level 6 dB. Only the generic sweeps drove it.
//   The inverse-square law is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSPLDistanceForLevel as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("110 dB at 1 ft, target 94 dB, free field -> 6.31 ft (16 dB = ~2.66 doublings)", () => {
  const r = compute({ L1_dB: 110, d1: 1, target_L2_dB: 94, mode: "free_field", n_sources: 1 });
  assert.ok(near(r.delta_dB, 110 + 0 + 0 - 94), "L1 + factor + 10logN - L2 = 16 dB");
  assert.ok(near(r.d2, 1 * Math.pow(10, 16 / 20)), "d2 = d1 10^(delta/20)");
  assert.ok(near(r.d2, 6.3096, 1e-4), "~6.31 ft");
  assert.equal(r.mode_factor_dB, 0, "free field factor 0");
});

test("One doubling of distance is a 20 log10(2) ~ 6.02 dB drop", () => {
  const drop = 20 * Math.log10(2);
  const r = compute({ L1_dB: 100, d1: 10, target_L2_dB: 100 - drop, mode: "free_field" });
  assert.ok(near(r.d2, 20, 1e-9), "a 6.02 dB drop -> exactly 2x the reference distance");
});

test("Hemispherical (+3) and indoors (+6) reach the target farther than free field", () => {
  const ff = compute({ L1_dB: 110, d1: 1, target_L2_dB: 94, mode: "free_field" }).d2;
  const hemi = compute({ L1_dB: 110, d1: 1, target_L2_dB: 94, mode: "hemispherical" }).d2;
  const ind = compute({ L1_dB: 110, d1: 1, target_L2_dB: 94, mode: "indoors" }).d2;
  assert.ok(near(hemi, ff * Math.pow(10, 3 / 20)), "+3 dB factor pushes d2 out");
  assert.ok(near(ind, ff * Math.pow(10, 6 / 20)), "+6 dB -> twice the free-field distance");
});

test("Guards: non-positive target, target above the adjusted reference, bad mode", () => {
  assert.ok(compute({ L1_dB: 110, d1: 1, target_L2_dB: 0, mode: "free_field" }).error, "zero target refused");
  assert.ok(compute({ L1_dB: 90, d1: 1, target_L2_dB: 100, mode: "free_field" }).error, "louder-than-reference target refused");
  assert.ok(compute({ L1_dB: 110, d1: 1, target_L2_dB: 94, mode: "spaceship" }).error, "unknown mode refused");
});
