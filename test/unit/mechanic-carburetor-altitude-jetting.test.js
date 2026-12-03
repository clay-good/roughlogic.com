// Carburetor main-jet altitude correction (density ratio): value-pin (calc-mechanic.js).
//
// computeCarburetorAltitudeJetting scales the main jet by the air-density ratio:
//   density = (P_act/P_base) x (T_base_R/T_act_R)   (absolute pressure x inverse absolute temp)
//   area_ratio = sqrt(density) ; diameter_ratio = density^(1/4)
//   corrected flow number = jet x area_ratio ; corrected diameter = dia x diameter_ratio
//   power_ratio = density ; power_loss% = (1 - density) x 100 ; richer when density < 1
// Only the generic sweeps drove it. The 459.67 Rankine offset, the sqrt-of-density area and
// fourth-root diameter, and the density power loss are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCarburetorAltitudeJetting } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Sea level (29.92/59F) up to 8000 ft (22.22 inHg/30.5F), jet 160 / 0.040 in", () => {
  const r = computeCarburetorAltitudeJetting({ baseline_pressure_inhg: 29.92, baseline_temp_f: 59, actual_pressure_inhg: 22.22, actual_temp_f: 30.5, jet_flow_number: 160, jet_diameter_in: 0.04 });
  assert.ok(near(r.pressure_ratio, 22.22 / 29.92), "pressure ratio");
  assert.ok(near(r.temperature_ratio, (59 + 459.67) / (30.5 + 459.67)), "inverse absolute-temp ratio");
  assert.ok(near(r.density_ratio, (22.22 / 29.92) * ((59 + 459.67) / (30.5 + 459.67))), "density = pressure x temp ratio");
  assert.ok(near(r.density_ratio, 0.7858268559887386));
  assert.ok(near(r.area_ratio, Math.sqrt(r.density_ratio)), "area scales as sqrt(density)");
  assert.ok(near(r.diameter_ratio, Math.pow(r.density_ratio, 0.25)), "diameter scales as density^(1/4)");
  assert.ok(near(r.corrected_jet_number, 160 * r.area_ratio), "corrected flow number = jet x area ratio");
  assert.ok(near(r.corrected_jet_number, 141.83500101636304));
  assert.ok(near(r.corrected_jet_diameter_in, 0.04 * r.diameter_ratio), "corrected diameter = dia x diameter ratio");
  assert.ok(near(r.corrected_jet_diameter_in, 0.037660987907430554));
  assert.ok(near(r.power_loss_pct, (1 - r.density_ratio) * 100), "power loss% = (1 - density) x 100");
  assert.ok(near(r.power_loss_pct, 21.41731440112614));
  assert.equal(r.richer, true, "thin air leans... no: a fixed jet goes RICH, so it needs a smaller jet");
});

test("The diameter correction is milder than the flow-number correction (4th root vs sqrt)", () => {
  const r = computeCarburetorAltitudeJetting({ baseline_pressure_inhg: 29.92, baseline_temp_f: 59, actual_pressure_inhg: 22.22, actual_temp_f: 30.5, jet_flow_number: 160, jet_diameter_in: 0.04 });
  assert.ok(r.diameter_ratio > r.area_ratio, "density^(1/4) is closer to 1 than density^(1/2) when density < 1");
});

test("Temperature matters: a hot day at altitude thins the air further than a cold one", () => {
  const cold = computeCarburetorAltitudeJetting({ baseline_pressure_inhg: 29.92, baseline_temp_f: 59, actual_pressure_inhg: 22.22, actual_temp_f: 30.5, jet_flow_number: 160 });
  const hot = computeCarburetorAltitudeJetting({ baseline_pressure_inhg: 29.92, baseline_temp_f: 59, actual_pressure_inhg: 22.22, actual_temp_f: 90, jet_flow_number: 160 });
  assert.ok(hot.density_ratio < cold.density_ratio, "warmer actual air is less dense");
  assert.ok(hot.corrected_jet_number < cold.corrected_jet_number, "and wants a smaller jet still");
});

test("Guards: a blank actual temperature and a non-positive pressure are refused", () => {
  assert.ok(computeCarburetorAltitudeJetting({ actual_pressure_inhg: 22.22, actual_temp_f: null, jet_flow_number: 160 }).error, "blank actual temp refused");
  assert.ok(computeCarburetorAltitudeJetting({ actual_pressure_inhg: 0, actual_temp_f: 30.5, jet_flow_number: 160 }).error, "zero actual pressure refused");
  assert.ok(computeCarburetorAltitudeJetting({ actual_pressure_inhg: 22.22, actual_temp_f: 30.5, jet_flow_number: 0, jet_diameter_in: 0 }).error, "no jet entered refused");
});
