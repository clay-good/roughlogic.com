// Activated-sludge oxygen and air demand: value-pin (calc-water.js).
//
// computeAerationOxygenDemand: AOR = oxygen factor x BOD removed + 4.6 x ammonia-N nitrified; the
//   standard oxygen requirement SOR = AOR / [alpha F 1.024^(T-20) (beta Cs,T - C) / Cs,20]; air scfm =
//   SOR / (0.075 x 0.232 x (SOTE/100) x 1440). Only the generic sweeps drove it. The 4.6 nitrification
//   factor, the SOR correction, and the air relation are authored here from the WEF aeration formula,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAerationOxygenDemand } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2000 lb BOD x 1.1 + 200 lb NH3 x 4.6 -> 3,120 lb/day oxygen demand", () => {
  const r = computeAerationOxygenDemand({ bod_removed_lb_day: 2000, oxygen_factor: 1.1, nh3_nitrified_lb_day: 200, sote_pct: 20 });
  assert.ok(near(r.o2_carbon_lb_day, 2200), "1.1 x 2000");
  assert.ok(near(r.o2_nitro_lb_day, 920), "4.6 x 200");
  assert.ok(near(r.o2_demand_lb_day, 3120), "carbon + nitrification");
});

test("SOR correction and air demand follow the WEF relation (defaults, T = 20 C)", () => {
  const r = computeAerationOxygenDemand({ bod_removed_lb_day: 2000, oxygen_factor: 1.1, nh3_nitrified_lb_day: 200, sote_pct: 20 });
  // alpha 0.5, F 0.9, beta 0.95, Cs,T = Cs,20 = 9.09, DO 2, T = (68-32)/1.8 = 20 -> theta^0 = 1
  const expectedRatio = 0.5 * 0.9 * Math.pow(1.024, 0) * (0.95 * 9.09 - 2) / 9.09;
  assert.ok(near(r.aor_sor_ratio, expectedRatio), "alpha F theta^(T-20) (beta Cs - C)/Cs20");
  assert.ok(near(r.sor_lb_day, 3120 / expectedRatio), "AOR / ratio");
  assert.ok(near(r.air_scfm, r.sor_lb_day / (0.075 * 0.232 * 0.2 * 1440)), "SOR / air factor");
});

test("Guards: non-positive BOD/factor, SOTE out of range, bad temperature", () => {
  assert.ok(computeAerationOxygenDemand({ bod_removed_lb_day: 0, oxygen_factor: 1.1, sote_pct: 20 }).error, "zero BOD refused");
  assert.ok(computeAerationOxygenDemand({ bod_removed_lb_day: 2000, oxygen_factor: 1.1, sote_pct: 0 }).error, "zero SOTE refused");
  assert.ok(computeAerationOxygenDemand({ bod_removed_lb_day: 2000, oxygen_factor: 1.1, sote_pct: 20, water_temp_F: 200 }).error, "temperature over 104 F refused");
});
