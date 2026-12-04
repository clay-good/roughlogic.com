// Solar water pump sizing: value-pin (calc-reliefwater.js).
//
// computeSolarWaterPumpSizing: USDA NRCS ND Technical Note No. 1. Eq. 7.1 design flow = daily demand /
//   (peak sun hours x 60); Eq. 7.3 hydraulic power = (8.34 lb/gal / 33,000 ft-lb/min/hp) x W/hp x TDH x Q,
//   input = hydraulic / efficiency; Eq. 7.5 array = input / derate; Eq. 5.1 hydraulic workload (m^4) =
//   TDH(m) x daily demand(L). Expected values authored from those equations and the exact conversions
//   (1 hp = 745.699872 W, 1 ft = 0.3048 m, 1 gal = 3.785411784 L), not read from the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSolarWaterPumpSizing as compute } from "../../calc-reliefwater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const W_PER_HP = 745.699872;
const M_PER_FT = 0.3048;
const L_PER_GAL = 3.785411784;

test("1,000 gpd, 2.52 peak sun hours, 150 ft TDH, 0.60 pump, 0.85 derate", () => {
  const r = compute({ daily_demand_gpd: 1000, peak_sun_hours: 2.52, tdh_ft: 150, pump_efficiency: 0.6, panel_derate: 0.85, storage_days: 3 });
  const flow = 1000 / (2.52 * 60);
  const hyd = 8.34 / 33000 * W_PER_HP * 150 * flow;
  assert.ok(near(r.design_flow_gpm, flow), "Eq. 7.1 ~ 6.61 gpm");
  assert.ok(near(r.hydraulic_w, hyd), "Eq. 7.3 hydraulic ~ 187.0 W");
  assert.ok(near(r.pump_input_w, hyd / 0.6), "/ efficiency ~ 311.6 W");
  assert.ok(near(r.array_min_w, hyd / 0.6 / 0.85), "Eq. 7.5 array ~ 366.6 W");
  assert.ok(near(r.workload_m4, 150 * M_PER_FT * 1000 * L_PER_GAL / 1000), "Eq. 5.1 ~ 173.1 m^4");
  assert.ok(near(r.storage_gal, 3 * 1000), "3 days x demand = 3000 gal");
});

test("efficiency entered as a percent above 1.0 is rejected", () => {
  assert.ok(compute({ daily_demand_gpd: 1000, peak_sun_hours: 5, tdh_ft: 100, pump_efficiency: 60 }).error);
});
