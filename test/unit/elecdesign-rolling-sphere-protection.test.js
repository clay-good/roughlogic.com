// Rolling-sphere protection (NFPA 780): value-pin (calc-elecdesign.js).
//
// computeRollingSphereProtection: for a mast of height h <= R, the protected ground radius is
//   d = sqrt(2 R h - h^2); when h >= R the radius caps at R. Area = pi d^2. Only the generic sweeps drove it.
//   The relation is authored here from NFPA 780, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRollingSphereProtection as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30 ft mast, 150 ft sphere -> 90 ft protected radius, 25,447 ft^2", () => {
  const r = compute({ mast_height_ft: 30, sphere_radius_ft: 150 });
  assert.ok(near(r.protected_radius_ft, Math.sqrt(2 * 150 * 30 - 30 * 30)), "sqrt(2Rh - h^2) = 90 ft");
  assert.ok(near(r.protected_area_ft2, Math.PI * 90 * 90), "pi d^2 = 25,447 ft^2");
  assert.equal(r.capped, false, "mast shorter than the sphere radius");
});

test("A mast at least as tall as the sphere radius caps the protected radius at R", () => {
  const r = compute({ mast_height_ft: 200, sphere_radius_ft: 150 });
  assert.equal(r.capped, true);
  assert.ok(near(r.protected_radius_ft, 150), "capped at R");
});

test("A smaller sphere (higher protection level) shields a smaller radius", () => {
  const std = compute({ mast_height_ft: 30, sphere_radius_ft: 150 }).protected_radius_ft;
  const high = compute({ mast_height_ft: 30, sphere_radius_ft: 100 }).protected_radius_ft;
  assert.ok(high < std, "100 ft sphere protects less than 150 ft");
});

test("Guards: non-positive mast or radius", () => {
  assert.ok(compute({ mast_height_ft: 0, sphere_radius_ft: 150 }).error, "zero mast refused");
  assert.ok(compute({ mast_height_ft: 30, sphere_radius_ft: 0 }).error, "zero radius refused");
});
