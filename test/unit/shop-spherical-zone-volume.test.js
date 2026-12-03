// Spherical-zone volume (segment of two bases): value-pin (calc-shop.js).
//
// computeSphericalZoneVolume is the prismatoid rule:
//   V = (pi h / 6)(3 r1^2 + 3 r2^2 + h^2)
// with r1, r2 the two flat circular face radii and h the perpendicular gap between them.
// It needs no parent-sphere radius. One base zero collapses to the spherical cap. Only the
// generic sweeps drove it. The formula and the one-base-zero -> cap identity are authored
// here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSphericalZoneVolume, computeSphericalCapVolume } from "../../calc-shop.js";

const GAL_PER_FT3 = 1728 / 231;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("r1=4, r2=3, h=2 -> (pi 2 / 6)(48 + 27 + 4)", () => {
  const r = computeSphericalZoneVolume({ base_radius_1_ft: 4, base_radius_2_ft: 3, zone_height_ft: 2 });
  assert.ok(near(r.volume_ft3, (Math.PI * 2 / 6) * (3 * 16 + 3 * 9 + 4)), "(pi h/6)(3 r1^2 + 3 r2^2 + h^2)");
  assert.ok(near(r.volume_ft3, 82.72860654453122), "79 pi / 3 = 82.729 ft^3");
  assert.ok(near(r.volume_gal, r.volume_ft3 * GAL_PER_FT3), "ft^3 x 1728/231");
  assert.equal(r.is_cap, false, "two non-zero bases -> not a cap");
});

test("One base zero reproduces the spherical cap of height h", () => {
  // With r2 = 0 the zone is a cap sitting on the r1 face. The matching sphere has
  // R where r1^2 = h(2R - h): r1 = 4, h = 2 -> R = 5, so a 10 ft sphere, cap depth 2.
  const zone = computeSphericalZoneVolume({ base_radius_1_ft: 4, base_radius_2_ft: 0, zone_height_ft: 2 });
  const cap = computeSphericalCapVolume({ sphere_diameter_ft: 10, fill_depth_ft: 2 });
  assert.equal(zone.is_cap, true, "a zero base is flagged as a cap");
  assert.ok(near(zone.volume_ft3, cap.cap_volume_ft3), "zone(r,0,h) = spherical cap");
});

test("Guards: negative radius, zero height, and two zero bases are refused", () => {
  assert.ok(computeSphericalZoneVolume({ base_radius_1_ft: -1, base_radius_2_ft: 3, zone_height_ft: 2 }).error, "negative radius refused");
  assert.ok(computeSphericalZoneVolume({ base_radius_1_ft: 4, base_radius_2_ft: 3, zone_height_ft: 0 }).error, "zero height refused");
  assert.ok(computeSphericalZoneVolume({ base_radius_1_ft: 0, base_radius_2_ft: 0, zone_height_ft: 2 }).error, "both bases zero refused");
});
