// Countersink finished diameter from a plunge depth: value-pin (calc-machining.js).
//
// computeCountersinkDiameterFromDepth: inverse of the countersink-depth tile; from a plunge Z the cone
//   alone opens 2 Z tan(angle/2), and the finished (major) diameter D_cs = 2 Z tan(angle/2) + d, where d
//   is the diameter at the tool zero. Only the generic sweeps drove it. The cone trigonometry is authored
//   here, not read from the code, and checked for round-trip consistency with the forward relation.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCountersinkDiameterFromDepth as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.1438 in plunge, 82 deg, 0.25 in zero -> ~0.5 in finished diameter (inverse round-trip)", () => {
  const r = compute({ plunge_depth_in: 0.1438, included_angle_deg: 82, pilot_hole_dia_in: 0.25 });
  const tanHalf = Math.tan((82 / 2) * Math.PI / 180);
  assert.ok(near(r.cone_dia_in, 2 * 0.1438 * tanHalf), "2 Z tan(ang/2)");
  assert.ok(near(r.countersink_dia_in, 2 * 0.1438 * tanHalf + 0.25), "cone + zero diameter");
  assert.ok(near(r.countersink_dia_in, 0.5, 1e-3), "round-trips the 0.5 in c'sink");
});

test("A 90 deg sink from a zero pilot opens a diameter of twice the plunge (tan 45 = 1)", () => {
  const r = compute({ plunge_depth_in: 0.25, included_angle_deg: 90, pilot_hole_dia_in: 0 });
  assert.ok(near(r.cone_dia_in, 0.5), "2 x 0.25 x 1");
  assert.ok(near(r.countersink_dia_in, 0.5), "no pilot to add");
});

test("Guards: non-positive plunge, negative pilot, angle out of range", () => {
  assert.ok(compute({ plunge_depth_in: 0, included_angle_deg: 82, pilot_hole_dia_in: 0.25 }).error, "zero plunge refused");
  assert.ok(compute({ plunge_depth_in: 0.14, included_angle_deg: 82, pilot_hole_dia_in: -1 }).error, "negative pilot refused");
  assert.ok(compute({ plunge_depth_in: 0.14, included_angle_deg: 0, pilot_hole_dia_in: 0.25 }).error, "0 deg refused");
});
