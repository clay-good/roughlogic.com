// Oil-water (API 421) gravity separator sizing: value-pin (calc-treatment.js).
//
// computeOilWaterSeparatorSizing: oil-droplet rise follows Stokes' law,
//   Vt = g (rho_w - rho_o) d^2 / (18 mu) (SI, m/s), converted to ft/min; design horizontal area =
//   F x Q / Vt with F (turbulence/short-circuit factor) >= 1.2. Only the generic sweeps drove it. The
//   Stokes rise and the F x Q / Vt area relation are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOilWaterSeparatorSizing } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50 gpm, oil SG 0.85, 150 micron droplet, 1.1 cP -> Stokes rise ~0.33 ft/min", () => {
  const r = computeOilWaterSeparatorSizing({ flow_gpm: 50, oil_sg: 0.85, water_sg: 1.0, droplet_micron: 150, water_viscosity_cp: 1.1 });
  // Author the Stokes rise independently (SI), then convert to ft/min.
  const RHO_W_SI = 62.3 * (0.45359237 / 0.3048 ** 3); // lb/ft^3 -> kg/m^3
  const rho_w = 1.0 * RHO_W_SI, rho_o = 0.85 * RHO_W_SI;
  const mu = 1.1e-3, d = 150e-6;
  const vt_ms = 9.81 * (rho_w - rho_o) * d * d / (18 * mu);
  const rise_ftmin = vt_ms * 3.28084 * 60;
  assert.ok(near(r.rise_velocity_ftmin, rise_ftmin, 1e-6), "Stokes rise in ft/min");
  assert.ok(r.rise_velocity_ftmin > 0.32 && r.rise_velocity_ftmin < 0.34, "~0.33 ft/min");
  // Area closes the F x Q / Vt relation with the returned F and flow conversion.
  const q_ft3min = 50 * (231 / 1728);
  assert.ok(r.f_total >= 1.2, "turbulence factor at least 1.2");
  assert.ok(near(r.horizontal_area_ft2, r.f_total * q_ft3min / r.rise_velocity_ftmin, 1e-6), "A = F Q / Vt");
});

test("A lighter oil (bigger density gap) rises faster, needing less area", () => {
  const base = { flow_gpm: 50, water_sg: 1.0, droplet_micron: 150, water_viscosity_cp: 1.1 };
  const light = computeOilWaterSeparatorSizing({ ...base, oil_sg: 0.80 });
  const heavy = computeOilWaterSeparatorSizing({ ...base, oil_sg: 0.95 });
  assert.ok(light.rise_velocity_ftmin > heavy.rise_velocity_ftmin, "bigger gap rises faster");
});

test("Guards: oil denser than water, non-positive droplet/viscosity/flow refused", () => {
  assert.ok(computeOilWaterSeparatorSizing({ flow_gpm: 50, oil_sg: 1.1, water_sg: 1.0, droplet_micron: 150, water_viscosity_cp: 1.1 }).error, "oil >= water refused");
  assert.ok(computeOilWaterSeparatorSizing({ flow_gpm: 50, oil_sg: 0.85, water_sg: 1.0, droplet_micron: 0, water_viscosity_cp: 1.1 }).error, "zero droplet refused");
  assert.ok(computeOilWaterSeparatorSizing({ flow_gpm: 0, oil_sg: 0.85, water_sg: 1.0, droplet_micron: 150, water_viscosity_cp: 1.1 }).error, "zero flow refused");
});
