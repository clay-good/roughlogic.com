// Submerged-backfill Rankine earth pressure: value-pin (calc-geotech.js).
//
// computeSubmergedEarthPressure: below the water table the soil thrust uses the buoyant unit weight --
//   Pa' = 0.5 Ka (gamma_sat - 62.4) H^2 -- plus a separate hydrostatic thrust Pw = 0.5 x 62.4 x H^2, plus
//   a surcharge thrust Ka q H. Only the generic sweeps drove it. The effective-stress thrust split is
//   authored here (Das / NAVFAC DM-7.02), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSubmergedEarthPressure as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const GAMMA_W = 62.4;

test("phi 30, gamma_sat 125, H 10 -> buoyant 62.6, soil 1043.3, water 3120, total 4163.3 lb/ft", () => {
  const r = compute({ phi: 30, gamma_sat: 125, h_ft: 10, q: 0 });
  assert.ok(near(r.ka, 1 / 3), "Ka = 1/3");
  assert.ok(near(r.gamma_buoy, 125 - GAMMA_W), "buoyant 62.6 pcf");
  assert.ok(near(r.pa_soil, 0.5 * (1 / 3) * 62.6 * 100), "0.5 Ka gamma' H^2 = 1043.3");
  assert.ok(near(r.pw, 0.5 * GAMMA_W * 100), "0.5 gamma_w H^2 = 3120");
  assert.ok(near(r.pa_tot, r.pa_soil + r.pw), "soil + water (q = 0)");
});

test("Submergence roughly doubles the thrust versus the same soil dry; water dominates", () => {
  const r = compute({ phi: 30, gamma_sat: 125, h_ft: 10, q: 0 });
  assert.ok(near(r.dry_ref, 0.5 * (1 / 3) * 125 * 100), "dry reference = 2083.3");
  assert.ok(r.pa_tot / r.dry_ref > 1.9 && r.pa_tot / r.dry_ref < 2.1, "~2x dry");
  assert.ok(r.pw > r.pa_soil, "water thrust exceeds the soil thrust");
});

test("Guards: saturated weight not above water, non-positive height, phi out of range", () => {
  assert.ok(compute({ phi: 30, gamma_sat: 60, h_ft: 10 }).error, "gamma_sat <= 62.4 refused");
  assert.ok(compute({ phi: 30, gamma_sat: 125, h_ft: 0 }).error, "zero height refused");
  assert.ok(compute({ phi: 0, gamma_sat: 125, h_ft: 10 }).error, "phi 0 refused");
});
