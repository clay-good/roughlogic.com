// Unbalanced snow on a gable roof (ASCE 7-22 §7.6.1): value-pin (calc-construction.js).
//
// computeSnowUnbalancedGable builds the unbalanced case: a short roof (eave-to-
// ridge W <= 20 ft) puts the windward slope at 0 and the whole leeward at pg;
// a longer roof drops the windward slope to 0.3 ps and loads the leeward with
// ps plus a ridge drift surcharge pd = hd x gamma / sqrt(S), extending
// 8 hd sqrt(S) / 3 down-slope, with density gamma = 0.13 pg + 14 <= 30 pcf and
// the Eq. 7.6-1 drift height hd = 1.5 sqrt(pg^0.74 W^0.70 W2^1.7 / gamma). The
// unbalanced case applies in the 1/2-on-12 to 7-on-12 slope band. Only the generic
// sweeps drove it. Every constant is the ASCE 7-22 §7.6.1 / §7.7 value, authored
// here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSnowUnbalancedGable } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ASCE 7-22 recompute of the long-span example (pg 30, ps 25, 4-on-12, W 30, W2 0.5).
const pg = 30, ps = 25, rise = 4, W = 30, w2 = 0.5;
const gamma = Math.min(0.13 * pg + 14, 30);
const S = 12 / rise;
const hd = 1.5 * Math.sqrt(Math.pow(pg, 0.74) * Math.pow(W, 0.70) * Math.pow(w2, 1.7) / gamma);

test("Density gamma = 0.13 pg + 14, capped at 30 pcf (Eq. 7.7-1)", () => {
  const r = computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 4, eave_to_ridge_ft: 30, w2: 0.5 });
  assert.ok(near(r.gamma, 0.13 * 30 + 14), "gamma = 0.13 x 30 + 14 = 17.9 pcf");
  assert.ok(near(r.gamma, 17.9), "17.9 pcf");
  const heavy = computeSnowUnbalancedGable({ ground_snow_pg_psf: 200, flat_roof_ps_psf: 25, roof_rise_on_12: 4, eave_to_ridge_ft: 30, w2: 0.5 });
  assert.ok(near(heavy.gamma, 30), "gamma caps at 30 pcf for a very high pg");
});

test("Long span: windward = 0.3 ps, leeward = ps + drift surcharge", () => {
  const r = computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 4, eave_to_ridge_ft: 30, w2: 0.5 });
  assert.ok(near(r.windward_psf, 0.3 * 25), "windward slope drops to 0.3 ps = 7.5 psf");
  assert.ok(near(r.windward_psf, 7.5), "7.5 psf");
  assert.ok(near(r.hd_ft, hd), "hd from Eq. 7.6-1");
  assert.ok(near(r.surcharge_psf, hd * gamma / Math.sqrt(S)), "pd = hd x gamma / sqrt(S)");
  assert.ok(near(r.surcharge_psf, 23.529297140667353), "~23.5 psf surcharge");
  assert.ok(near(r.leeward_peak_psf, ps + hd * gamma / Math.sqrt(S)), "leeward peak = ps + surcharge");
  assert.ok(near(r.leeward_peak_psf, 48.52929714066735), "~48.5 psf");
});

test("Drift extent down-slope = 8 hd sqrt(S) / 3", () => {
  const r = computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 4, eave_to_ridge_ft: 30, w2: 0.5 });
  assert.ok(near(r.extent_ft, 8 * hd * Math.sqrt(S) / 3), "extent = 8 hd sqrt(S) / 3");
  assert.ok(near(r.extent_ft, 10.515886990242391), "~10.5 ft");
});

test("Short span (W <= 20 ft): windward 0, whole leeward at pg", () => {
  const r = computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 4, eave_to_ridge_ft: 18, w2: 0.5 });
  assert.ok(near(r.windward_psf, 0), "windward side carries no snow");
  assert.ok(near(r.leeward_peak_psf, 30), "leeward carries the full pg = 30 psf");
  assert.ok(near(r.surcharge_psf, 0), "no separate drift surcharge in the short-span form");
  assert.ok(near(r.extent_ft, 18), "the pg load covers the whole eave-to-ridge length");
  assert.ok(near(r.hd_ft, 0), "no drift height computed");
  // The short-span cutoff is exactly 20 ft: a 22-ft roof takes the long-span
  // drift form (windward drops to 0.3 ps, not 0).
  const justOver = computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 4, eave_to_ridge_ft: 22, w2: 0.5 });
  assert.ok(near(justOver.windward_psf, 0.3 * 25), "22 ft > 20 ft: long-span form, windward = 0.3 ps");
  assert.ok(justOver.surcharge_psf > 0, "a drift surcharge appears above 20 ft");
});

test("Slope angle = atan(rise/12); the band is 1/2-on-12 through 7-on-12 inclusive", () => {
  const r = computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 4, eave_to_ridge_ft: 30, w2: 0.5 });
  assert.ok(near(r.slope_deg, Math.atan(4 / 12) * 180 / Math.PI), "slope = atan(4/12) = 18.43 deg");
  assert.ok(near(r.slope_deg, 18.43494882292201), "18.43 deg");
  assert.equal(computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 0.5, eave_to_ridge_ft: 30, w2: 0.5 }).applicable, true, "1/2-on-12 is in the band");
  assert.equal(computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 7, eave_to_ridge_ft: 30, w2: 0.5 }).applicable, true, "7-on-12 is in the band (30.26 deg, not excluded)");
  assert.equal(computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 8, eave_to_ridge_ft: 30, w2: 0.5 }).applicable, false, "8-on-12 is too steep");
  assert.equal(computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 0.25, eave_to_ridge_ft: 30, w2: 0.5 }).applicable, false, "shallower than 1/2-on-12 is out of the band");
});

test("Non-positive inputs and an out-of-range W2 are refused", () => {
  assert.ok(computeSnowUnbalancedGable({ ground_snow_pg_psf: 0, flat_roof_ps_psf: 25, roof_rise_on_12: 4, eave_to_ridge_ft: 30 }).error, "zero pg refused");
  assert.ok(computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 0, roof_rise_on_12: 4, eave_to_ridge_ft: 30 }).error, "zero ps refused");
  assert.ok(computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 0, eave_to_ridge_ft: 30 }).error, "zero rise refused");
  assert.ok(computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 4, eave_to_ridge_ft: 0 }).error, "zero W refused");
  assert.ok(computeSnowUnbalancedGable({ ground_snow_pg_psf: 30, flat_roof_ps_psf: 25, roof_rise_on_12: 4, eave_to_ridge_ft: 30, w2: 1.5 }).error, "W2 > 1 refused");
});
