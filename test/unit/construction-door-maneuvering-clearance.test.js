// ADA / ICC A117.1 §404.2.4 front-approach door maneuvering clearance: value-pin
// (calc-construction.js).
//
// computeDoorManeuveringClearance checks the front approach: the pull side needs
// 60 in of depth perpendicular to the doorway and 18 in beyond the latch side;
// the push side (no closer, no latch) needs 48 in of depth and no latch-side
// strip. It also reports the footprint each face demands and the ratio between
// them. Only the generic bounds sweeps drove it; no test pinned the values. These
// figures are the ADA / A117.1 front-approach minimums, not read from the
// calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDoorManeuveringClearance } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Pull side front approach needs 60 in perpendicular and 18 in latch-side", () => {
  const r = computeDoorManeuveringClearance({ clear_perpendicular_in: 60, clear_latch_side_in: 18, door_clear_width_in: 32, side: "pull" });
  assert.equal(r.perp_ok, true, "60 in meets the 60 in pull depth");
  assert.equal(r.latch_ok, true, "18 in meets the 18 in latch strip");
  assert.equal(r.passes, true);
  // Just short on each.
  const shortPerp = computeDoorManeuveringClearance({ clear_perpendicular_in: 58, clear_latch_side_in: 18, side: "pull" });
  assert.equal(shortPerp.perp_ok, false, "58 in < 60 in");
  assert.ok(near(shortPerp.perpendicular_deficit_in, 2), "short by 2 in");
  const shortLatch = computeDoorManeuveringClearance({ clear_perpendicular_in: 60, clear_latch_side_in: 12, side: "pull" });
  assert.equal(shortLatch.latch_ok, false, "12 in < 18 in latch strip");
  assert.ok(near(shortLatch.latch_deficit_in, 6), "short by 6 in");
});

test("Push side (no closer/latch) needs 48 in and no latch-side strip", () => {
  const r = computeDoorManeuveringClearance({ clear_perpendicular_in: 48, clear_latch_side_in: 0, door_clear_width_in: 32, side: "push" });
  assert.equal(r.perp_ok, true, "48 in meets the push depth");
  assert.equal(r.latch_ok, true, "no latch strip required on this push face");
  assert.equal(r.passes, true, "passes with zero latch clearance");
  const shortPush = computeDoorManeuveringClearance({ clear_perpendicular_in: 46, clear_latch_side_in: 0, side: "push" });
  assert.equal(shortPush.perp_ok, false, "46 in < 48 in");
});

test("Required footprint: pull 60 x (width+18), push 48 x width", () => {
  const pull = computeDoorManeuveringClearance({ clear_perpendicular_in: 60, clear_latch_side_in: 18, door_clear_width_in: 32, side: "pull" });
  assert.ok(near(pull.required_width_in, 32 + 18), "pull width = door + 18 = 50 in");
  assert.ok(near(pull.required_area_sf, 60 * 50 / 144), "pull area = 20.83 sq ft");
  const push = computeDoorManeuveringClearance({ clear_perpendicular_in: 48, clear_latch_side_in: 0, door_clear_width_in: 32, side: "push" });
  assert.ok(near(push.required_width_in, 32), "push width = door = 32 in (no latch add)");
  assert.ok(near(push.required_area_sf, 48 * 32 / 144), "push area = 10.67 sq ft");
});

test("The pull face demands about 1.95x the push face footprint", () => {
  const pull = computeDoorManeuveringClearance({ clear_perpendicular_in: 60, clear_latch_side_in: 18, door_clear_width_in: 32, side: "pull" });
  // pull 20.833 / push 10.667 = 1.953.
  assert.ok(near(pull.area_ratio, (60 * 50 / 144) / (48 * 32 / 144)), "ratio of the two footprints");
  assert.ok(Math.abs(pull.area_ratio - 1.95) < 0.01, "about 1.95");
});

test("Bad side and non-positive depth/width are refused", () => {
  assert.ok(computeDoorManeuveringClearance({ clear_perpendicular_in: 60, side: "slide" }).error, "bad side refused");
  assert.ok(computeDoorManeuveringClearance({ clear_perpendicular_in: 0, side: "pull" }).error, "zero depth refused");
  assert.ok(computeDoorManeuveringClearance({ clear_perpendicular_in: 60, door_clear_width_in: 0, side: "pull" }).error, "zero door width refused");
});
