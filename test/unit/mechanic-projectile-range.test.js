// Level-ground projectile range: value-pin (calc-mechanic.js).
//
// computeProjectileRange is still-air point-projectile kinematics. For a level launch
// (height 0) the closed forms are:
//   range  R = v^2 sin(2 theta) / g
//   height H = v^2 sin^2(theta) / (2 g)
//   time   t = 2 v sin(theta) / g
// with g = 32.174 ft/s^2; the range peaks at 45 deg and complementary angles give
// equal range. Only the generic sweeps drove it. The closed forms and g are authored
// here, independent of the code's time-integration path.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeProjectileRange } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const G = 32.174;
const rad = (d) => d * Math.PI / 180;

test("Range = v^2 sin(2 theta) / g at a level launch", () => {
  const r = computeProjectileRange({ velocity_fps: 80, angle_deg: 45 });
  assert.ok(near(r.range_ft, 80 * 80 * Math.sin(rad(90)) / G), "80^2 sin90 / 32.174 = 198.9 ft");
  assert.ok(near(r.range_ft, 198.91838130167216));
});

test("Max height = v^2 sin^2(theta) / (2 g); time = 2 v sin(theta) / g", () => {
  const r = computeProjectileRange({ velocity_fps: 80, angle_deg: 45 });
  assert.ok(near(r.max_height_ft, 80 * 80 * Math.sin(rad(45)) ** 2 / (2 * G)), "v^2 sin^2 / 2g = 49.7 ft");
  assert.ok(near(r.flight_time_s, 2 * 80 * Math.sin(rad(45)) / G), "2 v sin / g = 3.52 s");
});

test("Complementary angles give equal range (30 and 60 deg)", () => {
  const thirty = computeProjectileRange({ velocity_fps: 80, angle_deg: 30 });
  const sixty = computeProjectileRange({ velocity_fps: 80, angle_deg: 60 });
  assert.ok(near(thirty.range_ft, sixty.range_ft), "sin(60) = sin(120): equal range");
  // Both below the 45-deg maximum.
  const peak = computeProjectileRange({ velocity_fps: 80, angle_deg: 45 });
  assert.ok(peak.range_ft > thirty.range_ft, "45 deg is the level-ground maximum");
});

test("Range scales with the SQUARE of launch speed", () => {
  const base = computeProjectileRange({ velocity_fps: 40, angle_deg: 45 });
  const dbl = computeProjectileRange({ velocity_fps: 80, angle_deg: 45 });
  assert.ok(near(dbl.range_ft, 4 * base.range_ft), "2x speed -> 4x range");
});

test("A launch height extends the flight and moves the best angle below 45 deg", () => {
  const r = computeProjectileRange({ velocity_fps: 80, angle_deg: 45, launch_height_ft: 20 });
  // best angle = atan(v / sqrt(v^2 + 2 g h)) < 45 deg when h > 0.
  assert.ok(near(r.best_angle_deg, Math.atan(80 / Math.sqrt(80 * 80 + 2 * G * 20)) * 180 / Math.PI), "best angle = atan(v/sqrt(v^2+2gh))");
  assert.ok(r.best_angle_deg < 45, "launch above the landing -> best angle below 45 deg");
  const level = computeProjectileRange({ velocity_fps: 80, angle_deg: 45 });
  assert.ok(r.range_ft > level.range_ft, "a 20 ft launch height reaches farther than a level one");
});

test("Out-of-range angle and non-positive speed are refused", () => {
  assert.ok(computeProjectileRange({ velocity_fps: 80, angle_deg: 0 }).error, "0 deg refused");
  assert.ok(computeProjectileRange({ velocity_fps: 80, angle_deg: 90 }).error, "90 deg refused");
  assert.ok(computeProjectileRange({ velocity_fps: 0, angle_deg: 45 }).error, "zero speed refused");
});
