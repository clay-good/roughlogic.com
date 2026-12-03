// Torus (doughnut) volume and surface area: value-pin (calc-shop.js).
//
// computeTorusVolume is Pappus's theorem for a ring torus of circular cross-section:
//   V  = 2 pi^2 R r^2   (tube area pi r^2 swept round the ring path 2 pi R)
//   SA = 4 pi^2 R r      (tube circumference 2 pi r swept the same way)
// with R = Dc/2 (ring centerline radius) and r = dt/2 (tube radius). Only the generic
// sweeps drove it. The two formulas and the 12 pi^2 / 24 pi^2 anchors are authored here,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTorusVolume } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Dc=12, dt=2 -> V = 2 pi^2 R r^2, SA = 4 pi^2 R r (R=6, r=1)", () => {
  const r = computeTorusVolume({ center_diameter_in: 12, tube_diameter_in: 2 });
  assert.ok(near(r.volume_in3, 2 * Math.PI * Math.PI * 6 * 1 * 1), "2 pi^2 R r^2");
  assert.ok(near(r.volume_in3, 12 * Math.PI * Math.PI), "12 pi^2 = 118.435 in^3");
  assert.ok(near(r.surface_area_in2, 4 * Math.PI * Math.PI * 6 * 1), "4 pi^2 R r");
  assert.ok(near(r.surface_area_in2, 24 * Math.PI * Math.PI), "24 pi^2 = 236.87 in^2");
  assert.ok(near(r.volume_ft3, r.volume_in3 / 1728), "in^3 / 1728");
  assert.ok(near(r.volume_gal, r.volume_in3 / 231), "in^3 / 231");
});

test("Volume scales with R and with the SQUARE of the tube radius", () => {
  const base = computeTorusVolume({ center_diameter_in: 12, tube_diameter_in: 2 });
  const fatTube = computeTorusVolume({ center_diameter_in: 12, tube_diameter_in: 4 });
  assert.ok(near(fatTube.volume_in3, 4 * base.volume_in3), "2x tube dia -> 4x volume");
  const bigRing = computeTorusVolume({ center_diameter_in: 24, tube_diameter_in: 2 });
  assert.ok(near(bigRing.volume_in3, 2 * base.volume_in3), "2x ring dia -> 2x volume");
});

test("Guards: non-positive sizes and a tube fatter than the ring are refused", () => {
  assert.ok(computeTorusVolume({ center_diameter_in: 0, tube_diameter_in: 2 }).error, "zero ring refused");
  assert.ok(computeTorusVolume({ center_diameter_in: 12, tube_diameter_in: 0 }).error, "zero tube refused");
  assert.ok(computeTorusVolume({ center_diameter_in: 2, tube_diameter_in: 3 }).error, "tube fatter than ring refused");
});
