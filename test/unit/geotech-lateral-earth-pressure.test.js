// Rankine lateral earth pressure: value-pin (calc-geotech.js).
//
// computeLateralEarthPressure: Ka = (1 - sin phi)/(1 + sin phi), Kp = 1/Ka; active thrust Pa = 0.5 Ka
//   gamma H^2 at H/3, plus a uniform-surcharge thrust Ka q H at H/2; passive Pp = 0.5 Kp gamma H^2. Only
//   the generic sweeps drove it. The Rankine coefficients and thrusts are authored here (Das / NAVFAC
//   DM-7.02), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLateralEarthPressure as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("phi 30, gamma 120, H 10 -> Ka 1/3, Kp 3, Pa 2000 lb/ft at H/3, Pp 18000", () => {
  const r = compute({ phi: 30, gamma: 120, h_ft: 10, q: 0 });
  assert.ok(near(r.ka, (1 - Math.sin(Math.PI / 6)) / (1 + Math.sin(Math.PI / 6))), "(1-sin30)/(1+sin30)");
  assert.ok(near(r.ka, 1 / 3), "Ka = 1/3");
  assert.ok(near(r.kp, 3), "Kp = 1/Ka");
  assert.ok(near(r.pa_base, (1 / 3) * 120 * 10), "Ka gamma H = 400 psf");
  assert.ok(near(r.pa_soil, 0.5 * (1 / 3) * 120 * 100), "0.5 Ka gamma H^2 = 2000");
  assert.ok(near(r.y_bar, 10 / 3), "resultant at H/3");
  assert.ok(near(r.pp, 0.5 * 3 * 120 * 100), "0.5 Kp gamma H^2 = 18000");
});

test("A uniform surcharge adds Ka q H and lifts the resultant toward H/2", () => {
  const r = compute({ phi: 30, gamma: 120, h_ft: 10, q: 200 });
  assert.ok(near(r.pa_surch, (1 / 3) * 200 * 10), "Ka q H = 666.67");
  assert.ok(near(r.pa_tot, r.pa_soil + r.pa_surch), "soil + surcharge");
  assert.ok(r.y_bar > 10 / 3, "surcharge raises the resultant above H/3");
});

test("Guards: phi out of (0,50), non-positive gamma/H, negative surcharge", () => {
  assert.ok(compute({ phi: 50, gamma: 120, h_ft: 10 }).error, "phi 50 refused");
  assert.ok(compute({ phi: 30, gamma: 0, h_ft: 10 }).error, "zero gamma refused");
  assert.ok(compute({ phi: 30, gamma: 120, h_ft: 0 }).error, "zero height refused");
  assert.ok(compute({ phi: 30, gamma: 120, h_ft: 10, q: -1 }).error, "negative surcharge refused");
});
