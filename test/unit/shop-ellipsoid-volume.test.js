// Ellipsoid volume: value-pin (calc-shop.js).
//
// computeEllipsoidVolume is V = (4/3) pi a b c = pi L W H / 6 (semi-axes L/2, W/2, H/2),
// with gallons = ft^3 x 1728/231 and a half-ellipsoid (dome/head) = V/2. Only the generic
// sweeps drove it. The formula and the gallon conversion are authored here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEllipsoidVolume } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const GAL = 1728 / 231;

test("Volume = pi L W H / 6", () => {
  const r = computeEllipsoidVolume({ length_ft: 10, width_ft: 6, height_ft: 4 });
  assert.ok(near(r.volume_ft3, Math.PI * 10 * 6 * 4 / 6), "pi x 240 / 6 = pi x 40 = 125.66 ft^3");
  assert.ok(near(r.volume_ft3, 125.66370614359171));
});

test("Gallons = ft^3 x 1728/231; half-ellipsoid = V/2", () => {
  const r = computeEllipsoidVolume({ length_ft: 10, width_ft: 6, height_ft: 4 });
  assert.ok(near(r.volume_gal, r.volume_ft3 * GAL), "x 1728/231 gallons");
  assert.ok(near(r.half_volume_ft3, r.volume_ft3 / 2), "dome = half the ellipsoid");
});

test("Equal axes make a sphere, (4/3) pi r^3", () => {
  const r = computeEllipsoidVolume({ length_ft: 6, width_ft: 6, height_ft: 6 });
  assert.ok(near(r.volume_ft3, 4 / 3 * Math.PI * 3 ** 3), "L=W=H=6 -> (4/3) pi 3^3");
  assert.equal(r.is_sphere, true, "flagged as a sphere");
});

test("Volume is linear in each axis", () => {
  const base = computeEllipsoidVolume({ length_ft: 10, width_ft: 6, height_ft: 4 });
  const dblH = computeEllipsoidVolume({ length_ft: 10, width_ft: 6, height_ft: 8 });
  assert.ok(near(dblH.volume_ft3, 2 * base.volume_ft3), "2x height -> 2x volume");
});

test("Guards: non-positive axes are refused", () => {
  assert.ok(computeEllipsoidVolume({ length_ft: 0, width_ft: 6, height_ft: 4 }).error, "zero length refused");
  assert.ok(computeEllipsoidVolume({ length_ft: 10, width_ft: 0, height_ft: 4 }).error, "zero width refused");
  assert.ok(computeEllipsoidVolume({ length_ft: 10, width_ft: 6, height_ft: 0 }).error, "zero height refused");
});
