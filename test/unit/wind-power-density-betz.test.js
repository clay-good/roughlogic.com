// Wind power density and the Betz limit: value-pin (calc-wind.js).
//
// computeWindPowerDensityBetz: power in wind = 1/2 rho A v^3 (rho as mass density = weight density / g);
//   Betz ceiling = 16/27 = 0.593; extracted = power x Cp; power scales with the cube of wind speed.
//   Authored from the kinetic-power relation and Betz's law, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindPowerDensityBetz as compute } from "../../calc-wind.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const FPS = 22 / 15, RHO = 0.0765, G = 32.174, FTLBHP = 550, KWHP = 0.745699872, BETZ = 16 / 27;

test("30 mph through a 100 ft rotor at Cp 0.45", () => {
  const r = compute({ wind_speed_mph: 30, air_density_pcf: RHO, rotor_diameter_ft: 100, power_coefficient: 0.45, alt_wind_speed_mph: 30 });
  assert.ok(near(r.swept_area_ft2, Math.PI / 4 * 100 * 100), "pi/4 D^2");
  const vf = 30 * FPS, A = Math.PI / 4 * 1e4;
  const kw = (0.5 * (RHO / G) * A * vf ** 3) / FTLBHP * KWHP;
  assert.ok(near(r.power_in_wind_kw, kw), "1/2 rho A v^3");
  assert.ok(near(r.betz_power_kw, kw * BETZ), "16/27 ceiling");
  assert.ok(near(r.extracted_power_kw, kw * 0.45), "power x Cp");
  assert.ok(near(r.betz_limit, 16 / 27), "0.593");
});

test("the cube law: 36 vs 30 mph is 1.728x the power", () => {
  const r = compute({ wind_speed_mph: 30, air_density_pcf: RHO, rotor_diameter_ft: 100, power_coefficient: 0.45, alt_wind_speed_mph: 36 });
  assert.ok(near(r.alt_ratio, Math.pow(36 / 30, 3)), "20% more wind -> 73% more power");
  assert.ok(near(r.alt_extracted_kw, r.extracted_power_kw * Math.pow(36 / 30, 3)));
  assert.ok(near(r.coefficient_of_betz_pct, 0.45 / BETZ * 100), "75.94% of Betz");
});

test("a Cp above the Betz limit is rejected", () => {
  const r = compute({ wind_speed_mph: 30, air_density_pcf: RHO, rotor_diameter_ft: 100, power_coefficient: 0.65, alt_wind_speed_mph: 30 });
  assert.ok(r.error && /Betz/.test(r.error));
});
