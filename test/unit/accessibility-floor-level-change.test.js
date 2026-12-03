// Floor level change: value-pin (calc-accessibility.js).
//
// computeFloorLevelChange: 2010 ADA 303 sets three thresholds -- a change of 1/4 in or less may be
//   vertical (303.2); 1/4 in to 1/2 in must be beveled at 1:2 or flatter, so the run is at least
//   twice the rise (303.3); over 1/2 in it must be a ramp under 405/406 (303.4). 302.2 caps carpet
//   pile at 1/2 in; 302.3 bars openings passing a 1/2 in sphere. Only the generic sweeps drove it.
//   The thresholds, the 1:2 bevel, and the ramp run are authored here from the standard, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFloorLevelChange } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1/2 in change needs a 1 in bevel run (1:2); 0.5 in run is too steep", () => {
  const r = computeFloorLevelChange({ level_change_in: 0.5, bevel_run_in: 0.5 });
  assert.ok(r.needs_bevel && !r.needs_ramp, "0.5 in is in the bevel band");
  assert.ok(near(r.required_bevel_run_in, 1.0), "0.5 x 2");
  assert.ok(!r.bevel_ok, "0.5 in run is a 1:1 slope, steeper than 1:2");
  assert.ok(near(r.bevel_run_deficit_in, 0.5), "1.0 - 0.5");
});

test("A 1/4 in change may be vertical; over 1/2 in becomes a ramp (the cliff)", () => {
  const vert = computeFloorLevelChange({ level_change_in: 0.25, bevel_run_in: 0 });
  assert.equal(vert.category, "vertical permitted");
  assert.ok(vert.level_ok, "no transition required at 1/4 in");
  const ramp = computeFloorLevelChange({ level_change_in: 0.625, bevel_run_in: 0, ramp_run_per_rise: 12 });
  assert.ok(ramp.needs_ramp, "over 1/2 in");
  assert.ok(near(ramp.ramp_run_required_in, 7.5), "0.625 x 12");
  assert.ok(near(ramp.bevel_run_if_under_in, 1.0), "0.5 x 2 had it stayed a bevel");
  assert.ok(near(ramp.cliff_multiple, 7.5), "7.5 / 1.0");
  assert.ok(near(ramp.over_by_in, 0.125), "0.625 - 0.5");
});

test("Carpet pile over 1/2 in fails; a 1/2 in opening is the sphere limit", () => {
  const carpet = computeFloorLevelChange({ level_change_in: 0, carpet_pile_in: 0.75 });
  assert.ok(!carpet.carpet_ok, "0.75 in > 0.5 in pile max");
  const opening = computeFloorLevelChange({ level_change_in: 0, opening_size_in: 0.5 });
  assert.ok(opening.opening_size_ok, "0.5 in is at the sphere limit");
});

test("Guards: negative inputs, non-positive ramp ratio, missing orientation flag", () => {
  assert.ok(computeFloorLevelChange({ level_change_in: -1 }).error, "negative change refused");
  assert.ok(computeFloorLevelChange({ level_change_in: 1, ramp_run_per_rise: 0 }).error, "ramp ratio must be positive");
  assert.ok(computeFloorLevelChange({ level_change_in: 0.5, opening_elongated: "x" }).error, "elongated flag must be yes/no");
});
