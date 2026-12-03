// Coulomb active earth pressure with wall friction and batter: value-pin (calc-geotech.js).
//
// computeCoulombEarthPressure: Ka = cos^2(phi - theta) / [cos^2(theta) cos(delta + theta)
//   (1 + sqrt(sin(phi+delta) sin(phi-alpha) / (cos(delta+theta) cos(theta-alpha))))^2]; the resultant acts
//   at (delta + theta) from horizontal. The level/frictionless/vertical case reduces exactly to Rankine
//   Ka0. Only the generic sweeps drove it. The Coulomb coefficient is authored here (Das / NAVFAC
//   DM-7.02), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoulombEarthPressure as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const d2r = (d) => d * Math.PI / 180;

function coulombKa(phi, delta, theta, alpha) {
  const P = d2r(phi), D = d2r(delta), T = d2r(theta), A = d2r(alpha);
  const s = Math.sqrt(Math.sin(P + D) * Math.sin(P - A) / (Math.cos(D + T) * Math.cos(T - A)));
  return Math.cos(P - T) ** 2 / (Math.cos(T) ** 2 * Math.cos(D + T) * (1 + s) ** 2);
}

test("phi 30, delta 20, vertical wall, level fill -> Ka 0.297, below the Rankine 1/3", () => {
  const r = compute({ phi: 30, delta: 20, theta: 0, alpha: 0, gamma: 120, h_ft: 10 });
  assert.ok(near(r.ka, coulombKa(30, 20, 0, 0)), "Coulomb closed form");
  assert.ok(near(r.ka, 0.297314, 1e-5), "~0.297");
  assert.ok(r.ka < 1 / 3, "wall friction lowers the thrust below Rankine");
  assert.ok(near(r.pa, 0.5 * r.ka * 120 * 100), "0.5 Ka gamma H^2");
  assert.ok(near(r.pa_h, r.pa * Math.cos(d2r(20))), "horizontal = Pa cos(delta+theta)");
  assert.ok(near(r.pa_v, r.pa * Math.sin(d2r(20))), "vertical = Pa sin(delta+theta)");
});

test("The frictionless, vertical, level case reduces exactly to Rankine Ka0", () => {
  const r = compute({ phi: 30, delta: 0, theta: 0, alpha: 0, gamma: 120, h_ft: 10 });
  assert.ok(near(r.ka, r.ka0), "Coulomb -> Rankine when delta = theta = alpha = 0");
  assert.ok(near(r.ka, 1 / 3), "= (1-sin30)/(1+sin30)");
});

test("Guards: delta > phi, batter theta >= 40, backfill alpha >= phi", () => {
  assert.ok(compute({ phi: 30, delta: 31, theta: 0, alpha: 0, gamma: 120, h_ft: 10 }).error, "delta > phi refused");
  assert.ok(compute({ phi: 30, delta: 20, theta: 40, alpha: 0, gamma: 120, h_ft: 10 }).error, "theta 40 refused");
  assert.ok(compute({ phi: 30, delta: 20, theta: 0, alpha: 30, gamma: 120, h_ft: 10 }).error, "alpha >= phi refused");
});
