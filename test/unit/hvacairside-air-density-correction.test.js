// Air density correction factor: value-pin (calc-hvacairside.js).
//
// computeAirDensityCorrection: DF = altitude factor x temperature factor, altitude =
//   (1 - 6.8754e-6 x elev)^5.2559 (ASHRAE barometric), temperature = 530/(460 + T). SCFM = ACFM x DF,
//   sensible constant = 1.08 x DF, rated static = rated_sp x DF. Authored from the ASHRAE relations,
//   not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAirDensityCorrection as compute } from "../../calc-hvacairside.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const altF = (elev) => Math.pow(1 - 6.8754e-6 * elev, 5.2559);

test("5000 ft at 70 F: ~17% thinner air, SCFM and constants scale by DF", () => {
  const r = compute({ elev_ft: 5000, T_F: 70, acfm: 1000, rated_sp: 1.0 });
  assert.ok(near(r.alt_factor, altF(5000)), "0.832 altitude factor");
  assert.ok(near(r.temp_factor, 1), "530/530 at 70 F");
  assert.ok(near(r.DF, altF(5000)), "DF = alt x temp");
  assert.ok(near(r.SCFM, 1000 * altF(5000)), "ACFM x DF");
  assert.ok(near(r.const_corr, 1.08 * altF(5000)), "1.08 x DF");
  assert.ok(near(r.sp_corr, 1.0 * altF(5000)), "rated_sp x DF");
});

test("120 F rooftop air at sea level is ~9% thinner by the temperature factor alone", () => {
  const r = compute({ elev_ft: 0, T_F: 120 });
  assert.ok(near(r.temp_factor, 530 / 580), "0.9138");
  assert.ok(near(r.DF, 530 / 580), "sea level -> alt factor 1");
});

test("Guards: blank temperature, negative airflow", () => {
  assert.ok(compute({ elev_ft: 0, T_F: "", acfm: 1000 }).error, "temperature required");
  assert.ok(compute({ elev_ft: 0, T_F: 70, acfm: -1 }).error, "ACFM >= 0");
});
