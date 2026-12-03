// Protruding objects: value-pin (calc-accessibility.js).
//
// computeProtrudingObject: 2010 ADA 307 limits horizontal protrusion to 4 in (wall), 4.5 in
//   (handrail), or 12 in (post) ONLY where the leading edge is over 27 in and not over 80 in above
//   the floor; below 27 in a cane finds it, above 80 in a person walks under. 307.4 requires 80 in of
//   vertical clearance, else a barrier with a leading edge 27 in maximum; 307.5 bars reducing the
//   required route width. Only the generic sweeps drove it. The 27/80 in band, the three projection
//   limits, and the barrier rule are authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeProtrudingObject } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Wall object at 48 in projecting 6 in: 4 in max, over by 2; three fixes", () => {
  const r = computeProtrudingObject({ mounting: "wall", leading_edge_height_in: 48, projection_in: 6, corridor_width_in: 44, required_route_width_in: 36, vertical_clearance_in: 80 });
  assert.ok(r.in_zone, "48 in is in the 27-80 band");
  assert.equal(r.max_projection_in, 4, "wall limit");
  assert.ok(!r.projection_ok && near(r.projection_excess_in, 2), "6 - 4");
  assert.ok(near(r.drop_to_cane_zone_in, 21), "48 - 27");
  assert.ok(near(r.raise_above_zone_in, 32), "80 - 48");
  assert.ok(near(r.remaining_width_in, 38) && r.width_ok, "44 - 6 >= 36");
});

test("A post gets 12 in; below 27 in 307.2 places no projection limit", () => {
  const post = computeProtrudingObject({ mounting: "post", leading_edge_height_in: 48, projection_in: 10, corridor_width_in: 60, vertical_clearance_in: 80 });
  assert.equal(post.max_projection_in, 12, "three times the wall allowance");
  assert.ok(post.projection_ok, "10 < 12");
  const low = computeProtrudingObject({ mounting: "wall", leading_edge_height_in: 20, projection_in: 10, corridor_width_in: 60, vertical_clearance_in: 80 });
  assert.ok(!low.in_zone && low.projection_ok, "below 27 in, unlimited by 307.2");
});

test("Vertical clearance under 80 in needs a barrier with a 27 in max leading edge", () => {
  const noBar = computeProtrudingObject({ mounting: "wall", leading_edge_height_in: 48, projection_in: 2, corridor_width_in: 60, vertical_clearance_in: 78, barrier_edge_height_in: 0 });
  assert.ok(!noBar.vertical_ok && !noBar.overhead_ok, "78 in, no barrier");
  const highBar = computeProtrudingObject({ mounting: "wall", leading_edge_height_in: 48, projection_in: 2, corridor_width_in: 60, vertical_clearance_in: 78, barrier_edge_height_in: 36 });
  assert.ok(!highBar.barrier_ok, "barrier edge 36 in > 27 in");
  const okBar = computeProtrudingObject({ mounting: "wall", leading_edge_height_in: 48, projection_in: 2, corridor_width_in: 60, vertical_clearance_in: 78, barrier_edge_height_in: 27 });
  assert.ok(okBar.barrier_ok && okBar.overhead_ok, "barrier edge at 27 in");
});

test("Guards: bad mounting, non-positive height/width, negative projection", () => {
  assert.ok(computeProtrudingObject({ mounting: "ceiling", leading_edge_height_in: 48, corridor_width_in: 60 }).error, "mounting must be wall/handrail/post");
  assert.ok(computeProtrudingObject({ mounting: "wall", leading_edge_height_in: 0, corridor_width_in: 60 }).error, "zero height refused");
  assert.ok(computeProtrudingObject({ mounting: "wall", leading_edge_height_in: 48, projection_in: -1, corridor_width_in: 60 }).error, "negative projection refused");
});
