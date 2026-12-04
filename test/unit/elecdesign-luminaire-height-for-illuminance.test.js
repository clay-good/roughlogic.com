// Mounting height for a target illuminance (IES point method, inverse): value-pin (calc-elecdesign.js).
//
// computeLuminaireHeightForIlluminance: from E = I cos^3(angle)/h^2, h = sqrt(I cos^3(angle)/E); slant
//   distance = h/cos(angle). Only the generic sweeps drove it. The inverse is authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLuminaireHeightForIlluminance as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 cd, 50 fc at nadir -> h = sqrt(200) = 14.142 ft, distance 14.142 ft", () => {
  const r = compute({ intensity_cd: 10000, target_fc: 50, angle_deg: 0 });
  assert.ok(near(r.mount_height_ft, Math.sqrt(10000 * 1 / 50)), "sqrt(I cos^3/E)");
  assert.ok(near(r.distance_ft, r.mount_height_ft / 1), "h/cos(angle)");
  assert.ok(near(r.mount_height_ft, 14.142135623730951), "pinned");
});

test("Off-nadir (cos^3 < 1) lowers the mounting height for the same candela and target", () => {
  const nadir = compute({ intensity_cd: 10000, target_fc: 50, angle_deg: 0 }).mount_height_ft;
  const off = compute({ intensity_cd: 10000, target_fc: 50, angle_deg: 30 }).mount_height_ft;
  const c = Math.cos(30 * Math.PI / 180);
  assert.ok(near(off, Math.sqrt(10000 * c ** 3 / 50)), "cos^3 at 30 deg");
  assert.ok(off < nadir, "off-nadir mounts lower");
});

test("It is the inverse of the point-illuminance tile (round-trip at nadir)", () => {
  const r = compute({ intensity_cd: 10000, target_fc: 50, angle_deg: 0 });
  const E = 10000 * 1 / (r.mount_height_ft * r.mount_height_ft);
  assert.ok(near(E, 50, 1e-9), "that height reproduces 50 fc");
});

test("Guards: non-positive cd/target, angle out of [0,90)", () => {
  assert.ok(compute({ intensity_cd: 0, target_fc: 50 }).error, "zero cd refused");
  assert.ok(compute({ intensity_cd: 10000, target_fc: 50, angle_deg: 90 }).error, "90 deg refused");
});
