// Conical frustum volume: value-pin (calc-shop.js).
//
// computeFrustumVolume is the truncated-cone identity:
//   V = (pi h / 12)(D^2 + D d + d^2)
//   slant height = sqrt(h^2 + (R - r)^2) ; lateral area = pi (R + r) x slant
//   gallons = ft^3 x 1728/231 ; cubic yards = ft^3 / 27
// d = 0 gives a full cone; d = D a cylinder. Only the generic sweeps drove it. The
// formulas and conversions are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFrustumVolume } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const GAL = 1728 / 231;

test("Volume = (pi h / 12)(D^2 + D d + d^2)", () => {
  const r = computeFrustumVolume({ large_diameter_ft: 6, small_diameter_ft: 2, height_ft: 4 });
  assert.ok(near(r.volume_ft3, Math.PI * 4 * (36 + 12 + 4) / 12), "pi x 4 x 52 / 12 = 54.45 ft^3");
  assert.ok(near(r.volume_ft3, 54.45427266222308));
  assert.ok(near(r.volume_gal, r.volume_ft3 * GAL), "gallons = ft^3 x 1728/231");
  assert.ok(near(r.volume_yd3, r.volume_ft3 / 27), "yd^3 = ft^3 / 27");
});

test("Slant height = sqrt(h^2 + (R - r)^2); lateral = pi (R + r) slant", () => {
  const r = computeFrustumVolume({ large_diameter_ft: 6, small_diameter_ft: 2, height_ft: 4 });
  assert.ok(near(r.slant_height_ft, Math.sqrt(16 + (3 - 1) ** 2)), "sqrt(16 + 4) = 4.472");
  assert.ok(near(r.lateral_area_ft2, Math.PI * (3 + 1) * Math.sqrt(20)), "pi x 4 x 4.472 = 56.2");
});

test("A zero top diameter gives a full cone, pi D^2 h / 12", () => {
  const r = computeFrustumVolume({ large_diameter_ft: 6, small_diameter_ft: 0, height_ft: 4 });
  assert.ok(near(r.volume_ft3, Math.PI * 36 * 4 / 12), "d=0 -> pi D^2 h / 12 = full cone");
});

test("Equal diameters give a cylinder, pi R^2 h", () => {
  const r = computeFrustumVolume({ large_diameter_ft: 6, small_diameter_ft: 6, height_ft: 4 });
  assert.ok(near(r.volume_ft3, Math.PI * 9 * 4), "d=D -> pi R^2 h cylinder");
  assert.ok(near(r.slant_height_ft, 4), "straight wall -> slant = height");
});

test("Guards: non-positive large D / height and d > D are refused", () => {
  assert.ok(computeFrustumVolume({ large_diameter_ft: 0, small_diameter_ft: 2, height_ft: 4 }).error, "zero large D refused");
  assert.ok(computeFrustumVolume({ large_diameter_ft: 6, small_diameter_ft: 8, height_ft: 4 }).error, "d > D refused");
  assert.ok(computeFrustumVolume({ large_diameter_ft: 6, small_diameter_ft: 2, height_ft: 0 }).error, "zero height refused");
});
