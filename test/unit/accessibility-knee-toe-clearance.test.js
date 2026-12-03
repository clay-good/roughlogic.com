// Knee and toe clearance: value-pin (calc-accessibility.js).
//
// computeKneeToeClearance: 2010 ADA 306. Toe clearance is the space between the floor and 9 in; knee
//   clearance is 9 in to 27 in. A knee zone exists only where the underside is 27 in or higher. Knee
//   depth is 11 in minimum at 9 in and 8 in minimum at 27 in, tapering 1 in per 6 in (3 in over the
//   18 in span). Toe extends 17 in minimum, both zones 25 in maximum and 30 in wide minimum. Only the
//   generic sweeps drove it. The 27 in gate, the knee depths, the taper rate, and the widths are
//   authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeKneeToeClearance } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Underside 27 in: knee zone exists; 11 in at 9 in, 8 in at 27 in, taper 3 in", () => {
  const r = computeKneeToeClearance({ apron_height_in: 27, knee_depth_at_9_in: 11, knee_depth_at_27_in: 8, toe_depth_in: 17, clear_width_in: 30 });
  assert.ok(r.has_knee_zone, "27 in is the gate");
  assert.equal(r.required_knee_depth_at_9_in, 11);
  assert.equal(r.required_knee_depth_at_27_in, 8);
  assert.ok(near(r.taper_allowed_in, 3), "(27-9)/6 x 1");
  assert.ok(r.knee_ok && r.toe_ok && r.width_ok && r.passes);
});

test("An underside at 26 in has NO knee clearance, whatever the depth below", () => {
  const r = computeKneeToeClearance({ apron_height_in: 26, knee_depth_at_9_in: 20, knee_depth_at_27_in: 14, toe_depth_in: 17, clear_width_in: 30 });
  assert.ok(!r.has_knee_zone, "below 27 in");
  assert.ok(near(r.apron_shortfall_in, 1), "27 - 26");
  assert.ok(!r.passes, "no knee zone fails");
});

test("Toe 17 in min / 25 in max, width 30 in min", () => {
  const shortToe = computeKneeToeClearance({ apron_height_in: 27, knee_depth_at_9_in: 11, knee_depth_at_27_in: 8, toe_depth_in: 15, clear_width_in: 30 });
  assert.ok(!shortToe.toe_ok && near(shortToe.toe_deficit_in, 2), "17 - 15");
  const deepToe = computeKneeToeClearance({ apron_height_in: 27, knee_depth_at_9_in: 11, knee_depth_at_27_in: 8, toe_depth_in: 26, clear_width_in: 30 });
  assert.ok(deepToe.toe_over_max, "26 in > 25 in max");
  const narrow = computeKneeToeClearance({ apron_height_in: 27, knee_depth_at_9_in: 11, knee_depth_at_27_in: 8, toe_depth_in: 17, clear_width_in: 28 });
  assert.ok(!narrow.width_ok && near(narrow.width_deficit_in, 2), "30 - 28");
});

test("Guards: non-positive underside, negative knee/toe, non-positive width", () => {
  assert.ok(computeKneeToeClearance({ apron_height_in: 0, clear_width_in: 30 }).error, "zero underside refused");
  assert.ok(computeKneeToeClearance({ apron_height_in: 27, knee_depth_at_9_in: -1, clear_width_in: 30 }).error, "negative knee refused");
  assert.ok(computeKneeToeClearance({ apron_height_in: 27, clear_width_in: 0 }).error, "zero width refused");
});
