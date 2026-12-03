// Tire contact-patch area (ideal membrane): value-pin (calc-mechanic.js).
//
// computeTireContactPatch is the first-order membrane relation:
//   A = W / p  (corner load / inflation pressure) ; cm^2 = in^2 x 6.4516
// The corollary: average ground pressure ~ inflation pressure, independent of load.
// Only the generic sweeps drove it. The A = W/p relation and the 6.4516 cm^2/in^2 are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTireContactPatch } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("900 lb corner at 35 psi -> 25.7 in^2 (165.9 cm^2)", () => {
  const r = computeTireContactPatch({ corner_load_lb: 900, inflation_pressure_psi: 35 });
  assert.ok(near(r.contact_area_in2, 900 / 35), "A = W / p");
  assert.ok(near(r.contact_area_in2, 25.714285714285715));
  assert.ok(near(r.contact_area_cm2, r.contact_area_in2 * 6.4516), "1 in^2 = 6.4516 cm^2");
  assert.ok(near(r.contact_area_cm2, 165.89828571428572));
});

test("Airing down grows the patch inversely with pressure at the same load", () => {
  const hard = computeTireContactPatch({ corner_load_lb: 900, inflation_pressure_psi: 35 });
  const soft = computeTireContactPatch({ corner_load_lb: 900, inflation_pressure_psi: 15 });
  assert.ok(near(soft.contact_area_in2, 900 / 15), "15 psi -> 60 in^2");
  assert.ok(near(soft.contact_area_in2 / hard.contact_area_in2, 35 / 15), "patch scales as 1/p");
});

test("The patch grows linearly with corner load at fixed pressure (average pressure constant)", () => {
  const light = computeTireContactPatch({ corner_load_lb: 500, inflation_pressure_psi: 35 });
  const heavy = computeTireContactPatch({ corner_load_lb: 1000, inflation_pressure_psi: 35 });
  assert.ok(near(heavy.contact_area_in2, light.contact_area_in2 * 2), "double the load -> double the patch");
});

test("Guards: non-positive load or pressure are refused", () => {
  assert.ok(computeTireContactPatch({ corner_load_lb: 0, inflation_pressure_psi: 35 }).error, "zero load refused");
  assert.ok(computeTireContactPatch({ corner_load_lb: 900, inflation_pressure_psi: 0 }).error, "zero pressure refused");
});
