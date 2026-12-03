// ADA stair treads and risers: value-pin (calc-accessibility.js).
//
// computeAdaStairCheck: 2010 ADA 504.2 requires risers 4 in to 7 in and treads 11 in minimum; 504.3
//   bars open risers; 504.5 caps the leading-edge radius at 1/2 in, the nosing projection at 1-1/2 in,
//   and the riser slope at 30 degrees from vertical. Holding the total rise, dropping to a 7 in riser
//   adds risers, and each added tread adds 11 in of run. Only the generic sweeps drove it. The riser
//   and tread bounds and the compliance-cost arithmetic are authored here from the standard, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAdaStairCheck } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("The builder's 7.75 in / 10 in flight misses both bounds", () => {
  const r = computeAdaStairCheck({ riser_height_in: 7.75, tread_depth_in: 10, total_rise_in: 108.5, open_risers: "no", nosing_projection_in: 1, leading_edge_radius_in: 0.25, riser_slope_deg: 0 });
  assert.ok(!r.riser_ok && r.riser_too_tall, "7.75 > 7 in max");
  assert.ok(near(r.riser_deficit_in, 0.75), "7.75 - 7");
  assert.ok(!r.tread_ok && near(r.tread_deficit_in, 1), "11 - 10");
  assert.ok(!r.passes);
});

test("Compliance cost at a fixed total rise: more risers, more run", () => {
  const r = computeAdaStairCheck({ riser_height_in: 7.75, tread_depth_in: 10, total_rise_in: 108.5, open_risers: "no", nosing_projection_in: 1, leading_edge_radius_in: 0.25, riser_slope_deg: 0 });
  assert.equal(r.risers_as_built, 14, "round(108.5/7.75)");
  assert.equal(r.risers_required, 16, "ceil(108.5/7)");
  assert.ok(near(r.compliant_riser_in, 108.5 / 16), "even risers at the compliant count");
  assert.equal(r.treads_required, 15, "risers minus one");
  assert.ok(near(r.run_required_in, 165), "15 x 11");
  assert.ok(near(r.run_as_built_in, 130), "13 x 10");
  assert.ok(near(r.run_added_in, 35), "165 - 130");
});

test("Open risers and an over-limit nosing fail; a code flight within bounds passes", () => {
  const open = computeAdaStairCheck({ riser_height_in: 6, tread_depth_in: 11, total_rise_in: 60, open_risers: "yes", nosing_projection_in: 1, leading_edge_radius_in: 0.25, riser_slope_deg: 0 });
  assert.ok(!open.open_ok && !open.passes, "open risers barred");
  const nose = computeAdaStairCheck({ riser_height_in: 6, tread_depth_in: 11, total_rise_in: 60, open_risers: "no", nosing_projection_in: 2, leading_edge_radius_in: 0.25, riser_slope_deg: 0 });
  assert.ok(!nose.nosing_ok, "2 in > 1.5 in max");
  const good = computeAdaStairCheck({ riser_height_in: 6, tread_depth_in: 11, total_rise_in: 60, open_risers: "no", nosing_projection_in: 1, leading_edge_radius_in: 0.5, riser_slope_deg: 30 });
  assert.ok(good.passes, "within every bound");
});

test("Guards: non-positive riser/tread/total, out-of-range slope", () => {
  assert.ok(computeAdaStairCheck({ riser_height_in: 0 }).error, "zero riser refused");
  assert.ok(computeAdaStairCheck({ riser_height_in: 6, tread_depth_in: 0 }).error, "zero tread refused");
  assert.ok(computeAdaStairCheck({ riser_height_in: 6, tread_depth_in: 11, total_rise_in: 60, riser_slope_deg: 120 }).error, "slope over 90 refused");
});
