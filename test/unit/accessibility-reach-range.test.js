// Reach ranges: value-pin (calc-accessibility.js).
//
// computeReachRange: 2010 ADA 308 is four rules. Forward unobstructed: 15-48 in. Forward over an
//   obstruction: 48 in to 20 in of depth, 44 in from 20 to 25 in, nothing past 25 in. Side
//   unobstructed: 15-48 in. Side over an obstruction: 48 in to 10 in of depth, 46 in from 10 to 24 in,
//   and the obstruction itself 34 in high maximum. Only the generic sweeps drove it. The four ranges,
//   the depth bands, and the 34 in obstruction ceiling are authored here from the standard, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeReachRange } from "../../calc-accessibility.js";

test("Forward obstructed: 48 in to 20 in depth, 44 in to 25 in, nothing past 25 in", () => {
  const shallow = computeReachRange({ approach: "forward", obstructed: "yes", obstruction_depth_in: 20, element_height_in: 48 });
  assert.equal(shallow.max_height_in, 48, "depth 20 in keeps the 48 in max");
  const deep = computeReachRange({ approach: "forward", obstructed: "yes", obstruction_depth_in: 25, element_height_in: 44 });
  assert.equal(deep.max_height_in, 44, "20-25 in depth drops to 44 in");
  assert.ok(deep.high_ok && deep.low_ok && deep.passes);
  const tooDeep = computeReachRange({ approach: "forward", obstructed: "yes", obstruction_depth_in: 26, element_height_in: 40 });
  assert.equal(tooDeep.max_height_in, null, "past 25 in no height complies");
  assert.ok(!tooDeep.depth_permitted && !tooDeep.passes);
});

test("Side obstructed: 48 in to 10 in depth, 46 in to 24 in; obstruction 34 in high max", () => {
  const r = computeReachRange({ approach: "side", obstructed: "yes", obstruction_depth_in: 24, obstruction_height_in: 34, element_height_in: 48 });
  assert.equal(r.max_height_in, 46, "depth 24 in gives 46 in");
  assert.ok(!r.high_ok && Math.abs(r.height_excess_in - 2) < 1e-9, "48 > 46");
  assert.ok(r.obstruction_height_ok, "34 in is at the ceiling");
  const tall = computeReachRange({ approach: "side", obstructed: "yes", obstruction_depth_in: 10, obstruction_height_in: 36, element_height_in: 46 });
  assert.ok(!tall.obstruction_height_ok && !tall.passes, "36 in obstruction too tall");
});

test("Unobstructed forward: 15-48 in; the 15 in floor is a rule", () => {
  const r = computeReachRange({ approach: "forward", obstructed: "no", element_height_in: 48 });
  assert.equal(r.max_height_in, 48);
  assert.equal(r.min_height_in, 15);
  assert.ok(r.passes);
  const low = computeReachRange({ approach: "forward", obstructed: "no", element_height_in: 12 });
  assert.ok(!low.low_ok && Math.abs(low.low_deficit_in - 3) < 1e-9, "12 in is below 15 in");
});

test("Guards: bad approach, obstructed with no depth, non-positive element height", () => {
  assert.ok(computeReachRange({ approach: "diagonal", obstructed: "no", element_height_in: 40 }).error, "approach must be forward/side");
  assert.ok(computeReachRange({ approach: "forward", obstructed: "yes", obstruction_depth_in: 0, element_height_in: 40 }).error, "obstructed needs a depth");
  assert.ok(computeReachRange({ approach: "forward", obstructed: "no", element_height_in: 0 }).error, "zero element height refused");
});
