// ASCE 7 §12.8.5 seismic overturning moment: value-pin (calc-construction.js).
//
// computeSeismicOverturningMoment distributes the base shear as §12.8.3
// (Fx = Cvx*V) and sums the overturning: the base moment M0 = Sum(Fi*hi), the
// moment about level x = Sum over forces above x of Fi*(hi-hx), and the §12.13.4
// soil-interface reduction 0.75*M0. Only the generic bounds sweeps drove it; no
// test pinned the values. These relations are from ASCE 7, not read from the
// calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSeismicOverturningMoment } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { base_shear_kip: 200, period_s: 0.4, stories: [{ w: 1000, h: 12 }, { w: 1000, h: 24 }, { w: 800, h: 36 }] };

// Independent recompute of the §12.8.3 forces (k = 1 at T = 0.4 s).
const SUM_WH = 1000 * 12 + 1000 * 24 + 800 * 36; // 64800
const FX = [1000 * 12, 1000 * 24, 800 * 36].map((wh) => (wh / SUM_WH) * 200);
const H = [12, 24, 36];

test("Base overturning moment M0 = Sum(Fi*hi)", () => {
  const r = computeSeismicOverturningMoment(EX);
  const m0 = FX[0] * 12 + FX[1] * 24 + FX[2] * 36;
  assert.ok(near(r.m_base_kipft, m0), "M0 = Sum Fi*hi = 5422.22 kip-ft");
  assert.ok(Math.abs(r.m_base_kipft - 5422.22) < 0.1, "about 5422 kip-ft");
});

test("The §12.13.4 foundation reduction is 0.75*M0", () => {
  const r = computeSeismicOverturningMoment(EX);
  assert.ok(near(r.m_base_reduced_kipft, 0.75 * r.m_base_kipft), "0.75*M0");
  assert.ok(near(r.m_base_reduced_kipft, 0.75 * 5422.222222222223), "4066.67 kip-ft");
});

test("Moment about each plane = Sum over forces above it of Fi*(hi-hj)", () => {
  const r = computeSeismicOverturningMoment(EX);
  // Planes are [0, 12, 24] (base, then each level height except the top).
  const m0 = FX[0] * 12 + FX[1] * 24 + FX[2] * 36;
  const m12 = FX[1] * (24 - 12) + FX[2] * (36 - 12);
  const m24 = FX[2] * (36 - 24);
  assert.ok(near(r.m_levels_kipft[0], m0), "base plane moment = M0");
  assert.ok(near(r.m_levels_kipft[1], m12), "moment about 12 ft = 3022.22");
  assert.ok(near(r.m_levels_kipft[2], m24), "moment about 24 ft = 1066.67");
});

test("The overturning moment decreases up the height", () => {
  const r = computeSeismicOverturningMoment(EX);
  assert.ok(r.m_levels_kipft[0] > r.m_levels_kipft[1], "base > mid");
  assert.ok(r.m_levels_kipft[1] > r.m_levels_kipft[2], "mid > upper");
  assert.equal(r.level_count, 3);
});

test("The base moment scales linearly with the base shear", () => {
  const r = computeSeismicOverturningMoment(EX);
  const dbl = computeSeismicOverturningMoment({ ...EX, base_shear_kip: 400 });
  assert.ok(near(dbl.m_base_kipft, 2 * r.m_base_kipft), "doubling V doubles M0");
});

test("Empty levels, non-increasing heights, and non-positive V/T are refused", () => {
  assert.ok(computeSeismicOverturningMoment({ base_shear_kip: 200, period_s: 0.4, stories: [] }).error, "no levels refused");
  assert.ok(computeSeismicOverturningMoment({ base_shear_kip: 0, period_s: 0.4, stories: [{ w: 1000, h: 12 }] }).error, "zero V refused");
  assert.ok(computeSeismicOverturningMoment({ base_shear_kip: 200, period_s: 0, stories: [{ w: 1000, h: 12 }] }).error, "zero T refused");
  assert.ok(computeSeismicOverturningMoment({ base_shear_kip: 200, period_s: 0.4, stories: [{ w: 1000, h: 24 }, { w: 1000, h: 12 }] }).error, "heights must increase bottom-up");
});
