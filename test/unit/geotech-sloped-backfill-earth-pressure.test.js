// Sloped-backfill Rankine earth pressure: value-pin (calc-geotech.js).
//
// computeSlopedBackfillEarthPressure: Ka = cos b (cos b - sqrt(cos^2 b - cos^2 phi)) / (cos b + sqrt(...))
//   for a backfill rising at beta; Pa = 0.5 Ka gamma H^2 acts parallel to the slope, with components
//   Pa cos beta (overturning) and Pa sin beta (on the heel). Only the generic sweeps drove it. The sloped
//   Rankine coefficient is authored here (Das / NAVFAC DM-7.02), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSlopedBackfillEarthPressure as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const d2r = (d) => d * Math.PI / 180;

function slopedKa(phi, beta) {
  const cb = Math.cos(d2r(beta)), cp = Math.cos(d2r(phi));
  const root = Math.sqrt(cb * cb - cp * cp);
  return cb * (cb - root) / (cb + root);
}

test("phi 30, beta 15, gamma 120, H 10 -> Ka 0.373 (above the level 1/3), Pa 2238 lb/ft", () => {
  const r = compute({ phi: 30, beta: 15, gamma: 120, h_ft: 10 });
  assert.ok(near(r.ka, slopedKa(30, 15)), "sloped Rankine closed form");
  assert.ok(near(r.ka, 0.372950, 1e-5), "~0.373");
  assert.ok(near(r.ka0, 1 / 3), "level Ka0 shown for contrast");
  assert.ok(r.ka > r.ka0, "a slope raises Ka above the level case");
  assert.ok(near(r.pa, 0.5 * r.ka * 120 * 100), "0.5 Ka gamma H^2");
  assert.ok(near(r.pa_h, r.pa * Math.cos(d2r(15))), "horizontal = Pa cos beta");
  assert.ok(near(r.pa_v, r.pa * Math.sin(d2r(15))), "vertical = Pa sin beta");
});

test("A level backfill (beta 0) reduces to the level Rankine Ka", () => {
  const r = compute({ phi: 30, beta: 0, gamma: 120, h_ft: 10 });
  assert.ok(near(r.ka, 1 / 3), "beta 0 -> 1/3");
  assert.ok(near(r.pa_v, 0), "no vertical component when level");
});

test("Guards: beta >= phi breaks the Rankine state; non-positive gamma/H", () => {
  assert.ok(compute({ phi: 30, beta: 30, gamma: 120, h_ft: 10 }).error, "beta = phi refused");
  assert.ok(compute({ phi: 30, beta: 15, gamma: 0, h_ft: 10 }).error, "zero gamma refused");
  assert.ok(compute({ phi: 30, beta: 15, gamma: 120, h_ft: 0 }).error, "zero height refused");
});
