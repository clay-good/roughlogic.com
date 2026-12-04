// Built-up beam shear flow and connector spacing: value-pin (calc-steel.js).
//
// computeShearFlowConnectorSpacing: shear flow q = V Q / I at a connected interface, Q = A y_bar the first
//   moment of the connected element about the neutral axis; max spacing s = n R / q (R per-connector capacity,
//   n connectors per row). Only the generic sweeps drove it. The mechanics are authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShearFlowConnectorSpacing as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("V 50 kip, cover plate A 6 in^2 at y 8 in, I 800 in^4, two 10 kip bolts -> q 3.0 kip/in, s 6.67 in", () => {
  const r = compute({ shear_kip: 50, area_in2: 6, ybar_in: 8, inertia_in4: 800, connector_kip: 10, connectors_per_row: 2 });
  assert.ok(near(r.first_moment_in3, 6 * 8), "Q = A y_bar = 48 in^3");
  assert.ok(near(r.q_kip_in, 50 * 48 / 800), "q = V Q / I = 3.0 kip/in");
  assert.ok(near(r.spacing_in, 2 * 10 / (50 * 48 / 800)), "s = n R / q = 6.667 in");
});

test("A larger shear flow (higher V) tightens the spacing", () => {
  const lo = compute({ shear_kip: 50, area_in2: 6, ybar_in: 8, inertia_in4: 800, connector_kip: 10, connectors_per_row: 2 }).spacing_in;
  const hi = compute({ shear_kip: 100, area_in2: 6, ybar_in: 8, inertia_in4: 800, connector_kip: 10, connectors_per_row: 2 }).spacing_in;
  assert.ok(hi < lo, "double V -> half the spacing");
});

test("Guards: element at the neutral axis (y=0), non-positive V/I/R", () => {
  assert.ok(compute({ shear_kip: 50, area_in2: 6, ybar_in: 0, inertia_in4: 800, connector_kip: 10 }).error, "y=0 carries no shear flow");
  assert.ok(compute({ shear_kip: 0, area_in2: 6, ybar_in: 8, inertia_in4: 800, connector_kip: 10 }).error, "zero V refused");
  assert.ok(compute({ shear_kip: 50, area_in2: 6, ybar_in: 8, inertia_in4: 800, connector_kip: 0 }).error, "zero R refused");
});
