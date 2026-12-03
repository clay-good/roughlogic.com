// Pipe insulation thickness for condensation control (dew-point balance): value-pin (calc-hvac.js).
//
// computePipeInsulationForCondensation finds the minimum jacket thickness that holds the outer surface at the
// ambient dew point. The ambient dew point is the Magnus inversion (authored here from the standard constants
// 6.112 hPa, 17.625, 243.04 C). The thickness is the outer radius r2 where the radial conduction to the dew
// point equals the film loss from the jacket:
//   2*pi*(k/12)*(dew - Tp)/ln(r2/r1) = h x (2*pi*r2/12) x (Tamb - dew).
// The dew point and the balance condition are authored here; the bisection result r2 is checked against that
// balance, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePipeInsulationForCondensation } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// Magnus dew point, authored from the published constants.
function dewPointF(Tamb_F, rh_pct) {
  const Tc = (Tamb_F - 32) * 5 / 9;
  const es = 6.112 * Math.exp(17.625 * Tc / (Tc + 243.04));
  const e = es * rh_pct / 100;
  const g = Math.log(e / 6.112);
  const dewC = 243.04 * g / (17.625 - g);
  return dewC * 9 / 5 + 32;
}

test("2.375 in OD, 40 F pipe, 75 F / 50% RH air, k 0.27, film 1.65 -> dew 55.1 F, ~0.119 in", () => {
  const r = computePipeInsulationForCondensation({ pipe_od_in: 2.375, pipe_temp_F: 40, ambient_F: 75, ambient_rh_pct: 50, k_btu_in_per_hr_ft2_F: 0.27, outside_film_coeff_btu_hr_ft2_F: 1.65 });
  assert.ok(near(r.dew_point_F, dewPointF(75, 50)), "ambient dew point from the Magnus inversion");
  assert.ok(near(r.dew_point_F, 55.10620929954769));
  assert.equal(r.no_risk, false);
  // The returned outer radius balances conduction-to-dewpoint against film loss.
  const r1 = 2.375 / 2;
  const cond = 2 * Math.PI * (0.27 / 12) * (r.dew_point_F - 40) / Math.log(r.r2_in / r1);
  const film = 1.65 * (2 * Math.PI * r.r2_in / 12) * (75 - r.dew_point_F);
  assert.ok(near(cond, film, 1e-4), "at r2 the conduction to the dew point equals the film loss");
  assert.ok(near(r.thickness_in, r.r2_in - r1), "thickness = r2 - r1");
  assert.ok(near(r.thickness_in, 0.11852830432681216, 1e-4));
});

test("A pipe already above the ambient dew point needs no condensation-control thickness", () => {
  const r = computePipeInsulationForCondensation({ pipe_od_in: 2.375, pipe_temp_F: 60, ambient_F: 75, ambient_rh_pct: 50 });
  assert.equal(r.no_risk, true, "60 F surface is above the 55.1 F dew point");
  assert.equal(r.thickness_in, 0);
  assert.ok(near(r.dew_point_F, dewPointF(75, 50)));
});

test("Higher ambient humidity raises the dew point and demands more thickness", () => {
  const dry = computePipeInsulationForCondensation({ pipe_od_in: 2.375, pipe_temp_F: 40, ambient_F: 75, ambient_rh_pct: 50 });
  const humid = computePipeInsulationForCondensation({ pipe_od_in: 2.375, pipe_temp_F: 40, ambient_F: 75, ambient_rh_pct: 70 });
  assert.ok(humid.dew_point_F > dry.dew_point_F, "70% RH has a higher dew point than 50%");
  assert.ok(humid.thickness_in > dry.thickness_in, "so it needs more insulation");
});

test("Guards: blank temps, non-positive OD, RH outside (0,100), ambient not warmer than pipe", () => {
  assert.ok(computePipeInsulationForCondensation({ pipe_od_in: 2.375, pipe_temp_F: null, ambient_F: 75, ambient_rh_pct: 50 }).error, "blank pipe temp refused");
  assert.ok(computePipeInsulationForCondensation({ pipe_od_in: 0, pipe_temp_F: 40, ambient_F: 75, ambient_rh_pct: 50 }).error, "zero OD refused");
  assert.ok(computePipeInsulationForCondensation({ pipe_od_in: 2.375, pipe_temp_F: 40, ambient_F: 75, ambient_rh_pct: 100 }).error, "100% RH refused");
  assert.ok(computePipeInsulationForCondensation({ pipe_od_in: 2.375, pipe_temp_F: 80, ambient_F: 75, ambient_rh_pct: 50 }).error, "pipe warmer than ambient refused");
});
