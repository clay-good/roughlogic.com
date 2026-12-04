// Turbine power-curve density correction (ISA barometric): value-pin (calc-wind.js).
//
// computeTurbineDensityCorrection: altitude factor = (1 - 6.8754e-6 h)^5.2559, temperature factor =
//   518.67 / (459.67 + T); site density = ref x tf x af; density ratio = site/ref. Power is LINEAR in
//   density (corrected curve = curve x ratio) but the IEC test scales SPEED by the cube root of the
//   ratio. Authored from the ISA relation and the IEC convention, not the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTurbineDensityCorrection as compute } from "../../calc-wind.js";

const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const RHO = 0.0765, TREF = 518.67;

test("5000 ft at the 59 F reference temperature", () => {
  const r = compute({ elevation_ft: 5000, air_temp_f: 59, reference_density_pcf: RHO, measured_power_kw: 1500, curve_power_kw: 1800, wind_speed_mph: 25, alt_air_temp_f: 20 });
  const af = Math.pow(1 - 6.8754e-6 * 5000, 5.2559);
  assert.ok(near(r.altitude_factor, af), "ISA barometric power law");
  assert.ok(near(r.temperature_factor, 1), "59 F is the reference, tf = 1");
  assert.ok(near(r.site_density_pcf, RHO * 1 * af));
  assert.ok(near(r.density_ratio, af), "ratio = tf x af, tf=1");
});

test("the curve is corrected linearly; the IEC speed factor is the cube root", () => {
  const r = compute({ elevation_ft: 5000, air_temp_f: 59, reference_density_pcf: RHO, measured_power_kw: 1500, curve_power_kw: 1800, wind_speed_mph: 25, alt_air_temp_f: 20 });
  assert.ok(near(r.corrected_curve_power_kw, 1800 * r.density_ratio), "linear in density");
  assert.ok(near(r.iec_speed_factor, Math.cbrt(r.density_ratio)), "IEC scales speed by cube root");
  assert.ok(near(r.iec_corrected_wind_mph, 25 * Math.cbrt(r.density_ratio)));
  assert.ok(near(r.measured_of_curve_pct, 1500 / 1800 * 100), "vs uncorrected curve");
  assert.ok(near(r.measured_of_corrected_pct, 1500 / r.corrected_curve_power_kw * 100), "vs corrected curve");
});
