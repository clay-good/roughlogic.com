// Cone-bottom tank partial volume: value-pin (calc-shop.js).
//
// computeConeBottomTankVolume is a cone-from-the-apex plus a straight cylinder:
//   depth h <= cone height Hc:  V = (pi R^2 / (3 Hc^2)) h^3   (radius grows r(h) = R h/Hc)
//   depth h >  Hc:              V = full cone (pi R^2 Hc / 3) + pi R^2 (h - Hc)
//   full = cone + pi R^2 Hcyl ; gallons = ft^3 x 1728/231
// The cone fills as the CUBE of depth. Only the generic sweeps drove it. The piecewise
// geometry and the gallon conversion are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConeBottomTankVolume } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const GAL = 1728 / 231;

test("Above the cone: V = full cone + straight cylinder", () => {
  const r = computeConeBottomTankVolume({ diameter_ft: 6, cone_height_ft: 3, cylinder_height_ft: 8, depth_ft: 6 });
  const coneFull = Math.PI * 9 * 3 / 3;
  assert.ok(near(r.volume_ft3, coneFull + Math.PI * 9 * (6 - 3)), "full cone + pi R^2 (6-3) = 113.1 ft^3");
  assert.ok(near(r.volume_ft3, 113.09733552923255));
  assert.ok(near(r.volume_gal, r.volume_ft3 * GAL), "gallons = ft^3 x 1728/231");
});

test("Full tank = cone + pi R^2 Hcyl; percent full follows", () => {
  const r = computeConeBottomTankVolume({ diameter_ft: 6, cone_height_ft: 3, cylinder_height_ft: 8, depth_ft: 6 });
  const full = Math.PI * 9 * 3 / 3 + Math.PI * 9 * 8;
  assert.ok(near(r.full_ft3, full), "cone + pi R^2 x 8 = 254.5 ft^3");
  assert.ok(near(r.percent_full, r.volume_ft3 / r.full_ft3 * 100), "44.4% full at 6 ft");
  assert.ok(near(r.percent_full, 44.44444444444445));
});

test("Within the cone the volume grows as the CUBE of depth", () => {
  // At h = Hc the cone formula must equal the full cone (1/3) pi R^2 Hc.
  const atCone = computeConeBottomTankVolume({ diameter_ft: 6, cone_height_ft: 3, cylinder_height_ft: 8, depth_ft: 3 });
  assert.ok(near(atCone.volume_ft3, Math.PI * 9 * 3 / 3), "h = Hc -> exactly the full cone");
  // Half the cone depth holds 1/8 of the cone (cube law).
  const half = computeConeBottomTankVolume({ diameter_ft: 6, cone_height_ft: 3, cylinder_height_ft: 8, depth_ft: 1.5 });
  assert.ok(near(half.volume_ft3, atCone.volume_ft3 / 8), "half the cone depth -> 1/8 the cone volume");
});

test("Depth beyond the tank height is clamped to full", () => {
  const over = computeConeBottomTankVolume({ diameter_ft: 6, cone_height_ft: 3, cylinder_height_ft: 8, depth_ft: 20 });
  assert.ok(near(over.volume_ft3, over.full_ft3), "over-tall depth reports the full tank");
  assert.ok(near(over.percent_full, 100), "100% full");
});

test("Guards: non-positive diameter, cone, and cylinder are refused", () => {
  assert.ok(computeConeBottomTankVolume({ diameter_ft: 0, cone_height_ft: 3, cylinder_height_ft: 8 }).error, "zero diameter refused");
  assert.ok(computeConeBottomTankVolume({ diameter_ft: 6, cone_height_ft: 0, cylinder_height_ft: 8 }).error, "zero cone refused");
  assert.ok(computeConeBottomTankVolume({ diameter_ft: 6, cone_height_ft: 3, cylinder_height_ft: 0 }).error, "zero cylinder refused");
});
