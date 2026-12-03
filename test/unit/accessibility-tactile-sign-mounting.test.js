// Tactile sign mounting: value-pin (calc-accessibility.js).
//
// computeTactileSignMounting: 2010 ADA 703.4.1 is two measurements from two characters -- 48 in
//   minimum from the LOWEST tactile baseline and 60 in maximum from the HIGHEST. A tactile block over
//   12 in cannot be mounted at all. 703.4.2 puts the sign alongside the latch side (not on the leaf
//   or hinge side) and requires an 18 x 18 in clear floor space beyond the door swing arc. Only the
//   generic sweeps drove it. The 48/60 in window, the 12 in block limit, and the position/space rules
//   are authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTactileSignMounting } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Lowest 48 in, block 4 in -> highest 52 in, both ends met; window 8 in", () => {
  const r = computeTactileSignMounting({ lowest_baseline_in: 48, tactile_block_height_in: 4, sign_position: "latch-side", clear_space_width_in: 18, clear_space_depth_in: 18, beyond_door_arc: "yes" });
  assert.ok(near(r.highest_baseline_in, 52), "48 + 4");
  assert.ok(r.low_ok && r.high_ok && r.height_ok, "48 >= 48 and 52 <= 60");
  assert.equal(r.window_height_in, 12, "60 - 48");
  assert.ok(near(r.lowest_max_in, 56) && near(r.usable_range_in, 8), "60 - 4; 56 - 48");
  assert.ok(r.passes);
});

test("Lowest 60 in pushes the highest past 60; a block over 12 in cannot be mounted", () => {
  const high = computeTactileSignMounting({ lowest_baseline_in: 60, tactile_block_height_in: 4, sign_position: "latch-side", clear_space_width_in: 18, clear_space_depth_in: 18, beyond_door_arc: "yes" });
  assert.ok(!high.high_ok && near(high.high_excess_in, 4), "64 - 60");
  const tall = computeTactileSignMounting({ lowest_baseline_in: 48, tactile_block_height_in: 13, sign_position: "latch-side", clear_space_width_in: 18, clear_space_depth_in: 18, beyond_door_arc: "yes" });
  assert.ok(!tall.mountable && tall.lowest_max_in === null, "13 in > the 12 in window");
});

test("On-leaf and hinge-side fail position; push-side-with-closer is the exception", () => {
  const onDoor = computeTactileSignMounting({ lowest_baseline_in: 50, tactile_block_height_in: 4, sign_position: "on-door", clear_space_width_in: 18, clear_space_depth_in: 18, beyond_door_arc: "yes" });
  assert.ok(!onDoor.position_ok && !onDoor.passes, "on the leaf fails");
  const push = computeTactileSignMounting({ lowest_baseline_in: 50, tactile_block_height_in: 4, sign_position: "push-side-closer", clear_space_width_in: 18, clear_space_depth_in: 18, beyond_door_arc: "yes" });
  assert.ok(push.position_ok, "703.4.2 exception");
  const inArc = computeTactileSignMounting({ lowest_baseline_in: 50, tactile_block_height_in: 4, sign_position: "latch-side", clear_space_width_in: 18, clear_space_depth_in: 18, beyond_door_arc: "no" });
  assert.ok(!inArc.space_ok, "space inside the swing arc fails");
});

test("Guards: bad position, non-positive baseline, non-positive clear space", () => {
  assert.ok(computeTactileSignMounting({ lowest_baseline_in: 50, sign_position: "ceiling", clear_space_width_in: 18, clear_space_depth_in: 18 }).error, "bad position refused");
  assert.ok(computeTactileSignMounting({ lowest_baseline_in: 0, sign_position: "latch-side", clear_space_width_in: 18, clear_space_depth_in: 18 }).error, "zero baseline refused");
  assert.ok(computeTactileSignMounting({ lowest_baseline_in: 50, sign_position: "latch-side", clear_space_width_in: 0, clear_space_depth_in: 18 }).error, "zero clear space refused");
});
