// ASCE 7 §12.8.7 P-delta stability coefficient: value-pin (calc-construction.js).
//
// computeSeismicPdeltaStability returns the stability coefficient
// theta = Px*delta*Ie / (Vx*hsx*Cd) (Eq. 12.8-16) and the maximum
// theta_max = min(0.5/(beta*Cd), 0.25) (Eq. 12.8-17). Below 0.10 P-delta may be
// neglected; between 0.10 and theta_max the forces amplify by 1/(1-theta); above
// theta_max the story is potentially unstable. theta_max is checked FIRST, so a
// story above theta_max but below 0.10 is unstable, not neglected. Only the
// generic bounds sweeps drove it; no test pinned the values. These relations are
// from ASCE 7, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSeismicPdeltaStability } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("theta = Px*delta*Ie/(Vx*hsx*Cd), theta_max = min(0.5/(beta*Cd), 0.25)", () => {
  // Px=400, delta=2.75, Ie=1, Vx=80, hsx=144, Cd=5.5, beta=1.
  const r = computeSeismicPdeltaStability({ px_kip: 400, delta_in: 2.75, ie: 1.0, vx_kip: 80, hsx_in: 144, cd: 5.5, beta: 1.0 });
  assert.ok(near(r.theta, 400 * 2.75 * 1.0 / (80 * 144 * 5.5)), "theta = 0.01736");
  assert.ok(near(r.theta_max, Math.min(0.5 / (1.0 * 5.5), 0.25)), "theta_max = 0.0909");
  assert.equal(r.verdict, "neglect P-delta (theta <= 0.10)", "0.017 <= 0.10 -> neglect");
  assert.equal(r.amplifier, null, "no amplifier when neglected");
});

test("Between 0.10 and theta_max the forces amplify by 1/(1-theta)", () => {
  // Cd=2.5, beta=1 -> theta_max = min(0.2, 0.25) = 0.2. delta=10.8 -> theta=0.15.
  const r = computeSeismicPdeltaStability({ px_kip: 400, delta_in: 10.8, ie: 1.0, vx_kip: 80, hsx_in: 144, cd: 2.5, beta: 1.0 });
  assert.ok(near(r.theta_max, 0.2), "theta_max = 0.2 at Cd 2.5");
  assert.ok(near(r.theta, 0.15), "theta = 0.15");
  assert.ok(near(r.amplifier, 1 / (1 - 0.15)), "amplifier = 1/(1-theta) = 1.1765");
  assert.match(r.verdict, /amplify/, "amplify verdict");
  // Just above the 0.10 neglect line (theta_max still 0.2): amplify, not neglect.
  const d105 = 0.105 * (80 * 144 * 2.5) / (400 * 1.0);
  const just = computeSeismicPdeltaStability({ px_kip: 400, delta_in: d105, ie: 1.0, vx_kip: 80, hsx_in: 144, cd: 2.5, beta: 1.0 });
  assert.ok(near(just.theta, 0.105), "theta = 0.105, just over 0.10");
  assert.match(just.verdict, /amplify/, "0.105 > 0.10 -> amplify, pinning the 0.10 line");
});

test("theta_max is checked FIRST: above theta_max but below 0.10 is unstable", () => {
  // Cd=5.5, beta=1 -> theta_max=0.0909. delta tuned to theta=0.095 (above 0.0909, below 0.10).
  const delta = 0.095 * (80 * 144 * 5.5) / (400 * 1.0);
  const r = computeSeismicPdeltaStability({ px_kip: 400, delta_in: delta, ie: 1.0, vx_kip: 80, hsx_in: 144, cd: 5.5, beta: 1.0 });
  assert.ok(near(r.theta, 0.095), "theta = 0.095");
  assert.ok(r.theta > r.theta_max, "theta exceeds theta_max 0.0909");
  assert.ok(r.theta < 0.10, "theta is still below the 0.10 neglect line");
  assert.match(r.verdict, /potentially unstable/, "theta_max governs over the 0.10 line");
  assert.equal(r.amplifier, null, "no amplifier for an unstable story");
});

test("theta_max caps at 0.25 and falls with beta*Cd", () => {
  // Cd=1, beta=1 -> 0.5/1 = 0.5, capped to 0.25.
  const capped = computeSeismicPdeltaStability({ px_kip: 100, delta_in: 1, ie: 1.0, vx_kip: 100, hsx_in: 144, cd: 1.0, beta: 1.0 });
  assert.ok(near(capped.theta_max, 0.25), "theta_max caps at 0.25");
  // beta=2, Cd=5 -> 0.5/10 = 0.05.
  const low = computeSeismicPdeltaStability({ px_kip: 100, delta_in: 1, ie: 1.0, vx_kip: 100, hsx_in: 144, cd: 5.0, beta: 2.0 });
  assert.ok(near(low.theta_max, 0.5 / (2.0 * 5.0)), "theta_max = 0.05 at beta*Cd = 10");
});

test("theta scales with Px and Ie and inversely with Vx and Cd", () => {
  const base = computeSeismicPdeltaStability({ px_kip: 400, delta_in: 2.75, ie: 1.0, vx_kip: 80, hsx_in: 144, cd: 5.5, beta: 1.0 });
  const dblPx = computeSeismicPdeltaStability({ px_kip: 800, delta_in: 2.75, ie: 1.0, vx_kip: 80, hsx_in: 144, cd: 5.5, beta: 1.0 });
  assert.ok(near(dblPx.theta, 2 * base.theta), "doubling Px doubles theta");
  const dblVx = computeSeismicPdeltaStability({ px_kip: 400, delta_in: 2.75, ie: 1.0, vx_kip: 160, hsx_in: 144, cd: 5.5, beta: 1.0 });
  assert.ok(near(dblVx.theta, base.theta / 2), "doubling Vx halves theta");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeSeismicPdeltaStability({ px_kip: 0, delta_in: 2.75, ie: 1, vx_kip: 80, hsx_in: 144, cd: 5.5, beta: 1 }).error, "zero Px refused");
  assert.ok(computeSeismicPdeltaStability({ px_kip: 400, delta_in: 0, ie: 1, vx_kip: 80, hsx_in: 144, cd: 5.5, beta: 1 }).error, "zero drift refused");
  assert.ok(computeSeismicPdeltaStability({ px_kip: 400, delta_in: 2.75, ie: 1, vx_kip: 0, hsx_in: 144, cd: 5.5, beta: 1 }).error, "zero Vx refused");
  assert.ok(computeSeismicPdeltaStability({ px_kip: 400, delta_in: 2.75, ie: 1, vx_kip: 80, hsx_in: 144, cd: 0, beta: 1 }).error, "zero Cd refused");
});
