// Circular arc from chord and rise: value-pin (calc-layout.js).
//
// computeCircularArc: R = (chord^2/4 + rise^2)/(2 rise), central angle = 2 acos((R - rise)/R), arc = R*angle.
//   Only the generic sweeps drove it. Values authored from circle geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCircularArc as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in chord, 4 in rise -> R 20, 73.74 deg, arc 25.74 in", () => {
  const a = 12, h = 4, R = (a * a + h * h) / (2 * h);
  const ang = 2 * Math.acos((R - h) / R);
  const r = compute({ chord_in: 24, rise_in: 4 });
  assert.ok(near(r.radius_in, R), "R = (chord^2/4 + rise^2)/(2 rise) = 20");
  assert.ok(near(r.central_angle_deg, ang * 180 / Math.PI), "central angle 73.74 deg");
  assert.ok(near(r.arc_length_in, R * ang), "arc = R x angle");
});

test("A semicircle: chord = diameter when rise = radius", () => {
  const r = compute({ chord_in: 10, rise_in: 5 }); // a=5, R=(25+25)/10=5
  assert.ok(near(r.radius_in, 5), "R = 5");
  assert.ok(near(r.central_angle_deg, 180), "semicircle");
});

test("Guards: non-positive chord or rise", () => {
  assert.ok(compute({ chord_in: 0, rise_in: 4 }).error, "zero chord");
  assert.ok(compute({ chord_in: 24, rise_in: 0 }).error, "zero rise");
});
