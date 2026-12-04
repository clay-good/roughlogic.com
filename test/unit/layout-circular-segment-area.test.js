// Circular segment area: value-pin (calc-layout.js).
//
// computeCircularSegmentArea: R from chord+rise, central angle theta = 2 acos((R-rise)/R), area =
//   (1/2) R^2 (theta - sin theta). Only the generic sweeps drove it. Values authored from circle
//   geometry (Machinery's Handbook), not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCircularSegmentArea as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in chord bowed 4 in -> R 20, 73.74 deg, segment 65.40 in^2", () => {
  const a = 12, h = 4, R = (a * a + h * h) / (2 * h), ang = 2 * Math.acos((R - h) / R);
  const r = compute({ chord_in: 24, rise_in: 4 });
  assert.ok(near(r.radius_in, R), "R = 20");
  assert.ok(near(r.central_angle_deg, ang * 180 / Math.PI), "73.74 deg");
  assert.ok(near(r.segment_area_in2, 0.5 * R * R * (ang - Math.sin(ang))), "(1/2) R^2 (theta - sin theta) = 65.40");
});

test("Guards: non-positive chord or rise", () => {
  assert.ok(compute({ chord_in: 0, rise_in: 4 }).error, "zero chord");
  assert.ok(compute({ chord_in: 24, rise_in: 0 }).error, "zero rise");
});
