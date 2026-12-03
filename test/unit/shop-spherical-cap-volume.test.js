// Spherical-cap / partial-fill volume: value-pin (calc-shop.js).
//
// computeSphericalCapVolume is standard solid geometry:
//   V_cap = (pi h^2 / 3)(3R - h)   for a fill depth h up from the bottom, R = D/2
//   V_full = (4/3) pi R^3 ; percent_full = 100 V_cap / V_full
// At h = R the cap is exactly half the sphere. Only the generic sweeps drove it. The
// formulas and the "3 ft in a 10 ft sphere = 21.6% full" fact are authored here, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSphericalCapVolume } from "../../calc-shop.js";

const GAL_PER_FT3 = 1728 / 231;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("D=10 ft, h=3 ft -> (pi 9 / 3)(15 - 3) and 21.6% full", () => {
  const r = computeSphericalCapVolume({ sphere_diameter_ft: 10, fill_depth_ft: 3 });
  assert.ok(near(r.cap_volume_ft3, (Math.PI * 9 / 3) * (3 * 5 - 3)), "(pi h^2/3)(3R - h)");
  assert.ok(near(r.cap_volume_ft3, 113.09733552923255), "36 pi = 113.097 ft^3");
  assert.ok(near(r.full_sphere_ft3, (4 / 3) * Math.PI * 125), "(4/3) pi R^3, R = 5");
  assert.ok(near(r.percent_full, 21.6), "a shallow fill is 21.6% full, not 30%");
  assert.ok(near(r.cap_volume_gal, r.cap_volume_ft3 * GAL_PER_FT3), "ft^3 x 1728/231");
});

test("h = R is exactly half the sphere (hemisphere)", () => {
  const r = computeSphericalCapVolume({ sphere_diameter_ft: 10, fill_depth_ft: 5 });
  assert.ok(near(r.cap_volume_ft3, r.full_sphere_ft3 / 2), "hemisphere = half the full sphere");
  assert.equal(r.is_hemisphere, true, "h = R flagged as a hemisphere");
  assert.ok(near(r.percent_full, 50));
});

test("h = D is the full sphere", () => {
  const r = computeSphericalCapVolume({ sphere_diameter_ft: 10, fill_depth_ft: 10 });
  assert.ok(near(r.cap_volume_ft3, r.full_sphere_ft3), "a full-depth cap is the whole sphere");
  assert.ok(near(r.percent_full, 100));
});

test("Guards: non-positive sizes and a fill past the diameter are refused", () => {
  assert.ok(computeSphericalCapVolume({ sphere_diameter_ft: 0, fill_depth_ft: 3 }).error, "zero diameter refused");
  assert.ok(computeSphericalCapVolume({ sphere_diameter_ft: 10, fill_depth_ft: 0 }).error, "zero depth refused");
  assert.ok(computeSphericalCapVolume({ sphere_diameter_ft: 10, fill_depth_ft: 11 }).error, "depth past diameter refused");
});
