// Tapered (frustum) tank partial volume from a dipstick depth: value-pin (calc-shop.js).
//
// computeTaperedTankVolume treats the liquid up to depth h as a frustum:
//   r(h) = R1 + (R2 - R1) h/H ;  V = (pi h/3)(R1^2 + R1 r(h) + r(h)^2)
//   full tank = (pi H/3)(R1^2 + R1 R2 + R2^2)
// It handles a widening bin or a narrowing hopper, and collapses to a cylinder when the two
// diameters match. Only the generic sweeps drove it. The frustum formula and the 4/10/12
// anchor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTaperedTankVolume } from "../../calc-shop.js";

const GAL_PER_FT3 = 1728 / 231;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Bottom 4 ft, top 10 ft, H=12 ft, depth 6 ft -> r=3.5, V = 2 pi x 23.25", () => {
  const r = computeTaperedTankVolume({ bottom_diameter_ft: 4, top_diameter_ft: 10, height_ft: 12, depth_ft: 6 });
  // R1 = 2, R2 = 5; r(6) = 2 + 3 x 6/12 = 3.5.
  assert.ok(near(r.radius_at_level, 2 + (5 - 2) * 6 / 12), "r(h) = R1 + (R2-R1) h/H");
  assert.ok(near(r.radius_at_level, 3.5));
  assert.ok(near(r.volume_ft3, (Math.PI * 6 / 3) * (2 * 2 + 2 * 3.5 + 3.5 * 3.5)), "(pi h/3)(R1^2 + R1 r + r^2)");
  assert.ok(near(r.volume_ft3, 146.08405839192537));
  assert.ok(near(r.volume_gal, r.volume_ft3 * GAL_PER_FT3), "gal = ft^3 x 1728/231");
  assert.ok(near(r.percent_full, 100 * r.volume_ft3 / r.full_ft3));
});

test("Full depth equals the full-tank frustum", () => {
  const r = computeTaperedTankVolume({ bottom_diameter_ft: 4, top_diameter_ft: 10, height_ft: 12, depth_ft: 12 });
  assert.ok(near(r.volume_ft3, (Math.PI * 12 / 3) * (2 * 2 + 2 * 5 + 5 * 5)), "full = (pi H/3)(R1^2 + R1 R2 + R2^2)");
  assert.ok(near(r.volume_ft3, r.full_ft3), "depth = H -> volume = full");
  assert.ok(near(r.percent_full, 100));
});

test("Equal diameters collapse to a straight cylinder", () => {
  const r = computeTaperedTankVolume({ bottom_diameter_ft: 6, top_diameter_ft: 6, height_ft: 10, depth_ft: 4 });
  assert.ok(near(r.volume_ft3, Math.PI * 3 * 3 * 4), "cylinder = pi R^2 h, R=3 h=4");
});

test("A depth past the tank height is clamped to full", () => {
  const r = computeTaperedTankVolume({ bottom_diameter_ft: 4, top_diameter_ft: 10, height_ft: 12, depth_ft: 20 });
  assert.ok(near(r.volume_ft3, r.full_ft3), "overfill reported as the full tank");
});

test("Guards: non-positive diameters/height and a negative depth are refused", () => {
  assert.ok(computeTaperedTankVolume({ bottom_diameter_ft: 0, top_diameter_ft: 10, height_ft: 12, depth_ft: 6 }).error, "zero bottom refused");
  assert.ok(computeTaperedTankVolume({ bottom_diameter_ft: 4, top_diameter_ft: 0, height_ft: 12, depth_ft: 6 }).error, "zero top refused");
  assert.ok(computeTaperedTankVolume({ bottom_diameter_ft: 4, top_diameter_ft: 10, height_ft: 0, depth_ft: 6 }).error, "zero height refused");
  assert.ok(computeTaperedTankVolume({ bottom_diameter_ft: 4, top_diameter_ft: 10, height_ft: 12, depth_ft: -1 }).error, "negative depth refused");
});
