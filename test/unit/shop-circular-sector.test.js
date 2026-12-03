// Circular sector (pie slice): value-pin (calc-shop.js).
//
// computeCircularSector is plane geometry: area = (1/2) r^2 theta, arc = r theta,
// chord = 2 r sin(theta/2), perimeter = arc + 2 r (theta in radians). Only the
// generic sweeps drove it. The formulas are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCircularSector } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const rad = (d) => d * Math.PI / 180;

test("Area = (1/2) r^2 theta; arc = r theta", () => {
  const r = computeCircularSector({ radius: 5, angle_deg: 60 });
  assert.ok(near(r.area, 0.5 * 25 * rad(60)), "0.5 x 25 x (pi/3) = 13.09");
  assert.ok(near(r.area, 13.08996938995747));
  assert.ok(near(r.arc_length, 5 * rad(60)), "5 x (pi/3) = 5.236");
});

test("Chord = 2 r sin(theta/2); perimeter = arc + 2 r", () => {
  const r = computeCircularSector({ radius: 5, angle_deg: 60 });
  assert.ok(near(r.chord, 2 * 5 * Math.sin(rad(60) / 2)), "2 x 5 x sin(30) = 5");
  assert.ok(near(r.chord, 5), "a 60-deg chord equals the radius");
  assert.ok(near(r.perimeter, 5 * rad(60) + 2 * 5), "arc + 2 radii = 15.236");
});

test("A full 360 deg is the whole circle (area pi r^2, arc 2 pi r)", () => {
  const r = computeCircularSector({ radius: 5, angle_deg: 360 });
  assert.ok(near(r.area, Math.PI * 25), "360 deg -> pi r^2");
  assert.ok(near(r.arc_length, 2 * Math.PI * 5), "360 deg -> 2 pi r");
});

test("Area and arc scale with the angle fraction", () => {
  const half = computeCircularSector({ radius: 5, angle_deg: 30 });
  const whole = computeCircularSector({ radius: 5, angle_deg: 60 });
  assert.ok(near(whole.area, 2 * half.area), "2x angle -> 2x area");
  assert.ok(near(whole.arc_length, 2 * half.arc_length), "2x angle -> 2x arc");
});

test("Guards: non-positive radius and out-of-range angle are refused", () => {
  assert.ok(computeCircularSector({ radius: 0, angle_deg: 60 }).error, "zero radius refused");
  assert.ok(computeCircularSector({ radius: 5, angle_deg: 0 }).error, "zero angle refused");
  assert.ok(computeCircularSector({ radius: 5, angle_deg: 400 }).error, "over 360 deg refused");
});
