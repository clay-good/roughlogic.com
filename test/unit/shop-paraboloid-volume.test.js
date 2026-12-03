// Paraboloid of revolution volume: value-pin (calc-shop.js).
//
// computeParaboloidVolume is the solid-of-revolution identity:
//   full volume   = (1/2) pi R^2 H          (exactly half the enclosing cylinder)
//   apex-up fill   = pi R^2 y^2 / (2 H)      (fills as the SQUARE of depth)
//   surface radius = R sqrt(y / H)
//   gallons = ft^3 x 1728/231 ; percent full = (y/H)^2
// Only the generic sweeps drove it. The formulas are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeParaboloidVolume } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const GAL = 1728 / 231;

test("Full volume = (1/2) pi R^2 H (half the enclosing cylinder)", () => {
  const r = computeParaboloidVolume({ base_diameter_ft: 4, height_ft: 3, fill_depth_ft: 1.5 });
  assert.ok(near(r.full_ft3, 0.5 * Math.PI * 4 * 3), "0.5 x pi x 2^2 x 3 = 18.85 ft^3");
  assert.ok(near(r.full_ft3, 18.84955592153876));
  assert.ok(near(r.full_ft3, 0.5 * Math.PI * 2 * 2 * 3), "exactly half of pi R^2 H cylinder");
  assert.ok(near(r.full_gal, r.full_ft3 * GAL), "gallons = ft^3 x 1728/231");
});

test("Fill volume = pi R^2 y^2 / (2 H): fills as the SQUARE of depth", () => {
  const r = computeParaboloidVolume({ base_diameter_ft: 4, height_ft: 3, fill_depth_ft: 1.5 });
  assert.ok(near(r.fill_ft3, Math.PI * 4 * 1.5 ** 2 / (2 * 3)), "pi x 4 x 2.25 / 6 = 4.712 ft^3");
  assert.ok(near(r.fill_ft3, 4.71238898038469));
  // Half the height holds a quarter of the volume.
  assert.ok(near(r.percent_full, (1.5 / 3) ** 2 * 100), "(y/H)^2 = 25% at half height");
  assert.ok(near(r.percent_full, 25));
});

test("Liquid-surface radius = R sqrt(y / H)", () => {
  const r = computeParaboloidVolume({ base_diameter_ft: 4, height_ft: 3, fill_depth_ft: 1.5 });
  assert.ok(near(r.radius_at_level, 2 * Math.sqrt(1.5 / 3)), "2 x sqrt(0.5) = 1.414 ft");
  assert.ok(near(r.radius_at_level, 1.4142135623730951));
});

test("Fill to the rim equals the full volume", () => {
  const r = computeParaboloidVolume({ base_diameter_ft: 4, height_ft: 3, fill_depth_ft: 3 });
  assert.ok(near(r.fill_ft3, r.full_ft3), "y = H -> full");
  assert.ok(near(r.percent_full, 100), "100% full at the rim");
});

test("Guards: non-positive base and height are refused", () => {
  assert.ok(computeParaboloidVolume({ base_diameter_ft: 0, height_ft: 3 }).error, "zero base refused");
  assert.ok(computeParaboloidVolume({ base_diameter_ft: 4, height_ft: 0 }).error, "zero height refused");
  assert.ok(computeParaboloidVolume({ base_diameter_ft: 4, height_ft: 3, fill_depth_ft: -1 }).error, "negative fill refused");
});
