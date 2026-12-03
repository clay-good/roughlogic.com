// Compound-miter angles for crown cut flat on the saw: value-pin (calc-shop.js).
//
// computeCompoundMiter is first-principles trig:
//   miter (saw table) = atan(sin(spring) / tan(corner/2))
//   bevel (blade tilt) = asin(cos(spring) x cos(corner/2))
// It reproduces the standard published chart: 38 deg spring / 90 deg corner -> 31.62 /
// 33.86, and 45 / 90 -> 35.26 / 30.00. Only the generic sweeps drove it. The two
// formulas and the chart values are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCompoundMiter } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const rad = (d) => d * Math.PI / 180;

test("38 deg spring / 90 deg corner -> 31.62 miter, 33.86 bevel (chart)", () => {
  const r = computeCompoundMiter({ spring_angle_deg: 38, corner_angle_deg: 90 });
  assert.ok(near(r.miter_angle_deg, Math.atan(Math.sin(rad(38)) / Math.tan(rad(45))) * 180 / Math.PI), "atan(sin38/tan45)");
  assert.ok(near(r.miter_angle_deg, 31.619006537464557), "31.62 deg miter");
  assert.ok(near(r.bevel_angle_deg, Math.asin(Math.cos(rad(38)) * Math.cos(rad(45))) * 180 / Math.PI), "asin(cos38 cos45)");
  assert.ok(near(r.bevel_angle_deg, 33.86291398096767), "33.86 deg bevel");
});

test("45 deg spring / 90 deg corner -> 35.26 miter, 30.00 bevel (chart)", () => {
  const r = computeCompoundMiter({ spring_angle_deg: 45, corner_angle_deg: 90 });
  assert.ok(near(r.miter_angle_deg, 35.264389682754654), "35.26 deg miter");
  assert.ok(near(r.bevel_angle_deg, 30), "exactly 30.00 deg bevel (asin(cos45 cos45) = asin(0.5))");
});

test("half_corner = corner / 2", () => {
  const r = computeCompoundMiter({ spring_angle_deg: 38, corner_angle_deg: 90 });
  assert.equal(r.half_corner_deg, 45, "90-deg corner -> 45-deg half");
});

test("Guards: out-of-range spring and corner angles are refused", () => {
  assert.ok(computeCompoundMiter({ spring_angle_deg: 0, corner_angle_deg: 90 }).error, "0 spring refused");
  assert.ok(computeCompoundMiter({ spring_angle_deg: 90, corner_angle_deg: 90 }).error, "90 spring refused");
  assert.ok(computeCompoundMiter({ spring_angle_deg: 38, corner_angle_deg: 0 }).error, "0 corner refused");
  assert.ok(computeCompoundMiter({ spring_angle_deg: 38, corner_angle_deg: 180 }).error, "180 corner refused");
});
