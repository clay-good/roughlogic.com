// ASCE 7 §12.8.3/§12.8.4 vertical distribution of seismic forces: value-pin
// (calc-construction.js).
//
// computeSeismicVerticalDistribution distributes the base shear up the height:
// Cvx = wx*hx^k / Sum(wi*hi^k) (Eq. 12.8-12), Fx = Cvx*V (Eq. 12.8-11), with the
// exponent k = 1 for T <= 0.5 s, 2 for T >= 2.5 s, linear between; the story shear
// Vx is the sum of the forces at and above the level (Eq. 12.8-13). Only the
// generic bounds sweeps drove it; no test pinned the values. These relations are
// from ASCE 7, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSeismicVerticalDistribution } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { base_shear_kip: 200, period_s: 0.4, stories: [{ w: 1000, h: 12 }, { w: 1000, h: 24 }, { w: 800, h: 36 }] };

test("k = 1 at short period; Cvx = w*h^k/Sum and Fx = Cvx*V", () => {
  const r = computeSeismicVerticalDistribution(EX);
  assert.equal(r.k, 1, "T = 0.4 s <= 0.5 s -> k = 1");
  // Sum(w*h) = 12000 + 24000 + 28800 = 64800.
  assert.ok(near(r.sigma_wh, 1000 * 12 + 1000 * 24 + 800 * 36), "Sum w*h^k = 64800");
  const lv = r.per_level;
  assert.ok(near(lv[0].cvx, 12000 / 64800), "Cvx level 1 = 0.1852");
  assert.ok(near(lv[2].cvx, 28800 / 64800), "Cvx top = 0.4444");
  assert.ok(near(lv[0].fx_kip, (12000 / 64800) * 200), "Fx level 1 = 37.04 kip");
  assert.ok(near(lv[2].fx_kip, (28800 / 64800) * 200), "Fx top = 88.89 kip");
});

test("The forces sum to V and the base story shear equals V (Eq. 12.8-13)", () => {
  const r = computeSeismicVerticalDistribution(EX);
  const sumF = r.per_level.reduce((a, l) => a + l.fx_kip, 0);
  assert.ok(near(sumF, 200), "Sum Fx = V");
  const sumCvx = r.per_level.reduce((a, l) => a + l.cvx, 0);
  assert.ok(near(sumCvx, 1), "Sum Cvx = 1");
  assert.ok(near(r.vx_base_kip, 200), "base story shear = V");
  assert.ok(near(r.fx_top_kip, r.per_level[2].fx_kip), "fx_top is the roof-level force");
});

test("Story shear Vx is the running sum of forces at and above the level", () => {
  const r = computeSeismicVerticalDistribution(EX);
  const lv = r.per_level;
  assert.ok(near(lv[2].vx_kip, lv[2].fx_kip), "top story shear = top force");
  assert.ok(near(lv[1].vx_kip, lv[2].fx_kip + lv[1].fx_kip), "middle = top + middle");
  assert.ok(near(lv[0].vx_kip, lv[2].fx_kip + lv[1].fx_kip + lv[0].fx_kip), "base = all three");
});

test("The exponent k interpolates linearly from 0.5 s to 2.5 s", () => {
  const atHalf = computeSeismicVerticalDistribution({ ...EX, period_s: 0.5 });
  assert.equal(atHalf.k, 1, "k = 1 at 0.5 s");
  const mid = computeSeismicVerticalDistribution({ ...EX, period_s: 1.5 });
  assert.ok(near(mid.k, 1 + (1.5 - 0.5) / 2), "k = 1.5 at 1.5 s");
  const atTwoFive = computeSeismicVerticalDistribution({ ...EX, period_s: 2.5 });
  assert.equal(atTwoFive.k, 2, "k = 2 at 2.5 s");
  const beyond = computeSeismicVerticalDistribution({ ...EX, period_s: 3.0 });
  assert.equal(beyond.k, 2, "k caps at 2 above 2.5 s");
  // A higher k throws more force to the upper levels (long-period whip).
  const lowK = computeSeismicVerticalDistribution({ ...EX, period_s: 0.4 });
  const hiK = computeSeismicVerticalDistribution({ ...EX, period_s: 2.5 });
  assert.ok(hiK.per_level[2].cvx > lowK.per_level[2].cvx, "k = 2 raises the top Cvx vs k = 1");
});

test("Empty levels, non-increasing heights, and non-positive V/T are refused", () => {
  assert.ok(computeSeismicVerticalDistribution({ base_shear_kip: 200, period_s: 0.4, stories: [] }).error, "no levels refused");
  assert.ok(computeSeismicVerticalDistribution({ base_shear_kip: 0, period_s: 0.4, stories: [{ w: 1000, h: 12 }] }).error, "zero V refused");
  assert.ok(computeSeismicVerticalDistribution({ base_shear_kip: 200, period_s: 0, stories: [{ w: 1000, h: 12 }] }).error, "zero T refused");
  assert.ok(computeSeismicVerticalDistribution({ base_shear_kip: 200, period_s: 0.4, stories: [{ w: 1000, h: 24 }, { w: 1000, h: 12 }] }).error, "heights must increase bottom-up");
});
