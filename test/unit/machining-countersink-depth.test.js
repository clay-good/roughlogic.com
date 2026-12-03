// Countersink plunge depth from the finished diameter: value-pin (calc-machining.js).
//
// computeCountersinkDepth: the print calls out the finished (major) DIAMETER but the machine is set to a
//   plunge DEPTH, so Z = (D_cs - d_hole) / (2 tan(angle/2)) below the pilot edge, and the full-cone
//   travel = D_cs / (2 tan(angle/2)). Only the generic sweeps drove it. The cone trigonometry is authored
//   here (82 deg inch flat-head), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCountersinkDepth as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.5 in c'sink, 82 deg, 0.25 in pilot -> Z = 0.1438 in, full cone 0.2876 in", () => {
  const r = compute({ countersink_dia_in: 0.5, included_angle_deg: 82, pilot_hole_dia_in: 0.25 });
  const tanHalf = Math.tan((82 / 2) * Math.PI / 180);
  assert.ok(near(r.z_in, (0.5 - 0.25) / (2 * tanHalf)), "(D - d) / (2 tan(ang/2))");
  assert.ok(near(r.z_in, 0.143798, 1e-5), "~0.1438 in");
  assert.ok(near(r.z_full_in, 0.5 / (2 * tanHalf)), "D / (2 tan(ang/2))");
});

test("A 90 deg sink from a zero pilot halves the diameter to the depth (tan 45 = 1)", () => {
  const r = compute({ countersink_dia_in: 0.5, included_angle_deg: 90, pilot_hole_dia_in: 0 });
  assert.ok(near(r.z_in, 0.25), "0.5 / (2 x 1)");
  assert.ok(near(r.z_full_in, 0.25), "full cone equals Z when the pilot is zero");
});

test("Guards: non-positive diameter, pilot >= c'sink, angle out of range", () => {
  assert.ok(compute({ countersink_dia_in: 0, included_angle_deg: 82, pilot_hole_dia_in: 0 }).error, "zero diameter refused");
  assert.ok(compute({ countersink_dia_in: 0.5, included_angle_deg: 82, pilot_hole_dia_in: 0.5 }).error, "pilot not less than c'sink refused");
  assert.ok(compute({ countersink_dia_in: 0.5, included_angle_deg: 180, pilot_hole_dia_in: 0.25 }).error, "180 deg refused");
});
