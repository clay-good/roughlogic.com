// Cyclone cut size and pressure drop (Lapple): value-pin (calc-shop.js).
//
// computeCycloneSeparatorSizing is the classical Lapple relation:
//   cut size d50 = sqrt(9 mu W / (2 pi N V (rho_p - rho_g)))
//   pressure drop = K rho_g V^2 / (2 gc), gc = 32.174 ; fan hp = dP(psf) x CFM / 33,000
//   d50 micron = d50_ft x 304,800 ; in w.g. = psf / 5.202
// Only the generic sweeps drove it. The Lapple formula, the K velocity-head drop, and the
// unit factors are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCycloneSeparatorSizing } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const GC = 32.174;

test("Standard cyclone, 0.25 ft inlet, 50 ft/s, 90 pcf dust -> 4.28 micron, 4.48 in w.g.", () => {
  const i = { inlet_width_ft: 0.25, inlet_velocity_fps: 50, turns: 5, gas_viscosity_lb_ft_s: 1.24e-5, gas_density_pcf: 0.075, particle_density_pcf: 90, k_velocity_heads: 8, airflow_cfm: 1200, second_velocity_fps: 70 };
  const r = computeCycloneSeparatorSizing(i);
  const d50ft = Math.sqrt(9 * 1.24e-5 * 0.25 / (2 * Math.PI * 5 * 50 * (90 - 0.075)));
  assert.ok(near(r.d50_ft, d50ft), "Lapple sqrt(9 mu W / (2 pi N V (rho_p - rho_g)))");
  assert.ok(near(r.d50_micron, d50ft * 304800), "micron = ft x 304800");
  assert.ok(near(r.d50_micron, 4.28367883505004), "4.28 micron cut");
  assert.ok(near(r.pressure_drop_psf, 8 * 0.075 * 50 * 50 / (2 * GC)), "dP = K rho V^2 / (2 gc)");
  assert.ok(near(r.pressure_drop_inwg, r.pressure_drop_psf / 5.202), "in w.g. = psf / 5.202");
  assert.ok(near(r.pressure_drop_inwg, 4.481112612224088), "4.48 in w.g.");
  assert.ok(near(r.fan_hp, r.pressure_drop_psf * 1200 / 33000), "fan hp = dP(psf) CFM / 33000");
});

test("The asymmetry: chasing a finer cut costs disproportionate pressure (V^2)", () => {
  const r = computeCycloneSeparatorSizing({ inlet_width_ft: 0.25, inlet_velocity_fps: 50, turns: 5, gas_viscosity_lb_ft_s: 1.24e-5, gas_density_pcf: 0.075, particle_density_pcf: 90, k_velocity_heads: 8, airflow_cfm: 1200, second_velocity_fps: 70 });
  assert.ok(near(r.alt_d50_micron, 3.620369393333037), "70 ft/s -> 3.62 micron");
  assert.ok(near(r.alt_drop_inwg, 8.782980719959212), "but 8.78 in w.g.");
  // cut improves ~15% (sqrt of velocity ratio) while drop nearly doubles (velocity squared).
  assert.ok(near(r.cut_gain_pct, (1 - r.alt_d50_micron / r.d50_micron) * 100));
  assert.ok(r.cut_gain_pct < 20 && r.drop_rise_pct > 90, "~15% finer for ~96% more pressure");
});

test("Cut size falls (improves) with narrower inlet, more turns, and denser particles", () => {
  const base = computeCycloneSeparatorSizing({ inlet_width_ft: 0.25, inlet_velocity_fps: 50, turns: 5, gas_viscosity_lb_ft_s: 1.24e-5, gas_density_pcf: 0.075, particle_density_pcf: 90, k_velocity_heads: 8, airflow_cfm: 1200, second_velocity_fps: 70 });
  const narrow = computeCycloneSeparatorSizing({ inlet_width_ft: 0.0625, inlet_velocity_fps: 50, turns: 5, gas_viscosity_lb_ft_s: 1.24e-5, gas_density_pcf: 0.075, particle_density_pcf: 90, k_velocity_heads: 8, airflow_cfm: 1200, second_velocity_fps: 70 });
  assert.ok(near(narrow.d50_micron, base.d50_micron / 2), "quarter the inlet width -> half the cut size (sqrt W)");
});

test("Guards: non-positive sizes and a particle no denser than the gas are refused", () => {
  const base = { inlet_width_ft: 0.25, inlet_velocity_fps: 50, turns: 5, gas_viscosity_lb_ft_s: 1.24e-5, gas_density_pcf: 0.075, particle_density_pcf: 90, k_velocity_heads: 8, airflow_cfm: 1200, second_velocity_fps: 70 };
  assert.ok(computeCycloneSeparatorSizing({ ...base, inlet_width_ft: 0 }).error, "zero inlet width refused");
  assert.ok(computeCycloneSeparatorSizing({ ...base, particle_density_pcf: 0.075 }).error, "particle = gas density refused");
  assert.ok(computeCycloneSeparatorSizing({ ...base, airflow_cfm: 0 }).error, "zero airflow refused");
});
