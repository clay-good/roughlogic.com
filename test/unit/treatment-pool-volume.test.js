// Pool volume (gallons from geometry): value-pin (calc-treatment.js).
//
// computePoolVolume: average depth = (shallow + deep)/2; surface area = L x W (rectangle),
//   (pi/4) L W (oval), or pi (D/2)^2 (round); volume ft^3 = area x avg depth; gallons = ft^3 x
//   (1728/231) (231 cu in per gallon). Only the generic sweeps drove it. The avg-depth, the three
//   area forms, and the 1728/231 ft^3-to-gallon factor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePoolVolume } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Rectangle 40 x 20, 3 ft shallow to 9 ft deep -> 4800 ft^3, ~35,906 gal", () => {
  const r = computePoolVolume({ shape: "rectangle", length_ft: 40, width_ft: 20, shallow_ft: 3, deep_ft: 9 });
  assert.equal(r.avg_depth_ft, 6);
  assert.equal(r.area_ft2, 800);
  assert.equal(r.volume_ft3, 4800);
  assert.ok(near(r.gallons, 4800 * (1728 / 231)), "gallons = ft^3 x 1728/231");
  assert.ok(r.gallons > 35906 && r.gallons < 35907, "~35,906 gal");
});

test("Round 24 ft dia at constant 4 ft; oval is pi/4 of the rectangle", () => {
  const round = computePoolVolume({ shape: "round", diameter_ft: 24, shallow_ft: 4, deep_ft: 4 });
  assert.ok(near(round.area_ft2, Math.PI * 12 * 12), "pi r^2");
  const rect = computePoolVolume({ shape: "rectangle", length_ft: 40, width_ft: 20, shallow_ft: 4, deep_ft: 4 });
  const oval = computePoolVolume({ shape: "oval", length_ft: 40, width_ft: 20, shallow_ft: 4, deep_ft: 4 });
  assert.ok(near(oval.area_ft2, (Math.PI / 4) * rect.area_ft2), "oval = pi/4 x bounding rectangle");
});

test("Guards: non-positive depths/dimensions and unknown shape refused", () => {
  assert.ok(computePoolVolume({ shape: "rectangle", length_ft: 40, width_ft: 20, shallow_ft: 0, deep_ft: 9 }).error, "zero depth refused");
  assert.ok(computePoolVolume({ shape: "rectangle", length_ft: 0, width_ft: 20, shallow_ft: 3, deep_ft: 9 }).error, "zero length refused");
  assert.ok(computePoolVolume({ shape: "hexagon", length_ft: 40, width_ft: 20, shallow_ft: 3, deep_ft: 9 }).error, "unknown shape refused");
});
