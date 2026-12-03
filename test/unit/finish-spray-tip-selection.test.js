// Airless spray tip selection: value-pin (calc-finish.js).
//
// computeSprayTipSelection: a three-digit tip number encodes fan width (first digit x 2 in, at 12 in) and
//   orifice (last two digits, thousandths of an inch). Flow follows the SQUARE of the orifice and the square
//   root of pressure: flow = ref_flow x (orifice/ref_orifice)^2 x sqrt(pressure/ref_pressure); coverage =
//   flow x 1604.1667 / wet film mils (one gallon at one mil covers 1604.17 sq ft); travel speed = coverage /
//   fan width ft. Only the generic sweeps drove it. The orifice flow law is authored here, not read.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSprayTipSelection as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Tip 515 at 2000 psi, 4 mil film (calibration tip) -> 10 in fan, 0.015 orifice, 0.24 gpm, 96.25 sqft/min, 115.5 fpm", () => {
  const r = compute({ tip_number: 515, pressure_psi: 2000, wet_film_mils: 4, ref_orifice_in: 0.015, ref_flow_gpm: 0.24, ref_pressure_psi: 2000 });
  assert.ok(near(r.fan_width_in, 5 * 2), "first digit x 2 = 10 in fan at 12 in");
  assert.ok(near(r.orifice_in, 15 / 1000), "last two digits in thousandths = 0.015 in");
  assert.ok(near(r.flow_gpm, 0.24 * (0.015 / 0.015) ** 2 * Math.sqrt(2000 / 2000)), "at the calibration point flow = ref 0.24 gpm");
  assert.ok(near(r.coverage_rate_sqft_min, r.flow_gpm * 1604.1667 / 4), "gpm x 1604.17 / mils");
  assert.ok(near(r.travel_speed_fpm, r.coverage_rate_sqft_min / (10 / 12)), "coverage / fan width ft = 115.5 fpm");
  assert.ok(near(r.gallons_per_hour, r.flow_gpm * 60), "gph = gpm x 60");
});

test("Flow scales with the square of the orifice (tip 517 passes more than 515)", () => {
  const t515 = compute({ tip_number: 515, pressure_psi: 2000, wet_film_mils: 4 }).flow_gpm;
  const t517 = compute({ tip_number: 517, pressure_psi: 2000, wet_film_mils: 4 }).flow_gpm;
  assert.ok(near(t517 / t515, (17 / 15) ** 2), "flow ratio = (orifice ratio)^2");
});

test("Guards: tip out of 100-999, non-positive pressure/film/calibration", () => {
  assert.ok(compute({ tip_number: 99, pressure_psi: 2000, wet_film_mils: 4 }).error, "two-digit tip refused");
  assert.ok(compute({ tip_number: 515, pressure_psi: 0, wet_film_mils: 4 }).error, "zero pressure refused");
  assert.ok(compute({ tip_number: 515, pressure_psi: 2000, wet_film_mils: 0 }).error, "zero film refused");
});
