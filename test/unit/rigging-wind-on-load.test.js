// Wind force and swing on a suspended load (ASCE wind pressure): value-pin (calc-rigging.js).
//
// computeWindOnLoad: dynamic pressure q = 0.00256 V^2 (V mph, psf); wind force = q x area x shape; the
//   pendant swing = atan(wind_force / weight). Only the generic sweeps drove it. The 0.00256 V^2 pressure
//   and the tilt angle are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindOnLoad } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 ft^2 sail, 30 mph, Cs 1.6, 10,000 lb load -> 2.304 psf, 737.3 lb, 4.22 deg swing", () => {
  const r = computeWindOnLoad({ sail_area_ft2: 200, wind_mph: 30, shape_coef: 1.6, load_weight_lb: 10000 });
  assert.ok(near(r.q_psf, 0.00256 * 30 * 30), "q = 0.00256 V^2");
  assert.ok(near(r.q_psf, 2.3040000000000003));
  assert.ok(near(r.wind_lb, r.q_psf * 200 * 1.6), "force = q x area x shape");
  assert.ok(near(r.wind_lb, 737.2800000000002));
  assert.ok(near(r.swing_deg, Math.atan(r.wind_lb / 10000) * 180 / Math.PI), "swing = atan(force / weight)");
  assert.ok(near(r.swing_deg, 4.216673918301969));
});

test("The pressure grows with the square of the wind speed", () => {
  const a = computeWindOnLoad({ sail_area_ft2: 200, wind_mph: 30, shape_coef: 1.6, load_weight_lb: 10000 });
  const b = computeWindOnLoad({ sail_area_ft2: 200, wind_mph: 60, shape_coef: 1.6, load_weight_lb: 10000 });
  assert.ok(near(b.q_psf / a.q_psf, 4), "double the wind, four times the pressure");
  assert.ok(near(b.wind_lb / a.wind_lb, 4), "and four times the force");
});

test("A lighter load swings further for the same wind force", () => {
  const heavy = computeWindOnLoad({ sail_area_ft2: 200, wind_mph: 30, shape_coef: 1.6, load_weight_lb: 10000 });
  const light = computeWindOnLoad({ sail_area_ft2: 200, wind_mph: 30, shape_coef: 1.6, load_weight_lb: 2000 });
  assert.ok(light.swing_deg > heavy.swing_deg, "same force, lighter load, bigger swing");
  assert.ok(near(light.wind_lb, heavy.wind_lb), "the wind force itself is unchanged by the weight");
});

test("Guards: non-positive area/shape/weight, negative wind", () => {
  assert.ok(computeWindOnLoad({ sail_area_ft2: 0, wind_mph: 30, load_weight_lb: 10000 }).error, "zero area refused");
  assert.ok(computeWindOnLoad({ sail_area_ft2: 200, wind_mph: -5, load_weight_lb: 10000 }).error, "negative wind refused");
  assert.ok(computeWindOnLoad({ sail_area_ft2: 200, wind_mph: 30, load_weight_lb: 0 }).error, "zero weight refused");
});
