// Coil / roll stock length from the annulus identity: value-pin (calc-fab.js).
//
// computeCoilLength: L = pi (OD^2 - ID^2) / (4 t) (the wound annulus unwound to a strip of the same
//   cross-section). Only the generic sweeps drove it. The identity is authored here, not read from the
//   code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoilLength as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("48 in OD, 16 in core, 0.024 in material -> 67020.6 in (5585 ft)", () => {
  const r = compute({ outside_diameter_in: 48, inside_diameter_in: 16, material_thickness_in: 0.024 });
  assert.ok(near(r.length_in, Math.PI * (48 * 48 - 16 * 16) / (4 * 0.024)), "pi(OD^2-ID^2)/(4t)");
  assert.ok(near(r.length_in, 67020.64, 1e-1), "~67021 in");
  assert.ok(near(r.length_ft, r.length_in / 12), "5585 ft");
});

test("Halving the thickness doubles the length wound to the same OD", () => {
  const thick = compute({ outside_diameter_in: 48, inside_diameter_in: 16, material_thickness_in: 0.024 });
  const thin = compute({ outside_diameter_in: 48, inside_diameter_in: 16, material_thickness_in: 0.012 });
  assert.ok(near(thin.length_in, 2 * thick.length_in), "half the thickness, twice the length");
});

test("Guards: OD positive, OD above core, thickness positive", () => {
  assert.ok(compute({ outside_diameter_in: 0, inside_diameter_in: 16, material_thickness_in: 0.024 }).error, "zero OD refused");
  assert.ok(compute({ outside_diameter_in: 16, inside_diameter_in: 16, material_thickness_in: 0.024 }).error, "OD = core refused");
  assert.ok(compute({ outside_diameter_in: 48, inside_diameter_in: 16, material_thickness_in: 0 }).error, "zero thickness refused");
});
