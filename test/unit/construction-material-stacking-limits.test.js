// Material stacking limits (OSHA 1926.250): value-pin (calc-construction.js).
//
// computeMaterialStackingLimits applies 29 CFR 1926.250(b) stacking rules: brick
// not more than 7 ft, tapered back 2 in per foot of height above 4 ft; concrete
// block tapered back one-half block per tier above 6 ft (no explicit height
// ceiling); lumber not more than 20 ft, or 16 ft where handled manually. Only the
// generic sweeps drove it. Every threshold is the OSHA 1926.250 value, authored
// here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMaterialStackingLimits } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Brick: max 7 ft, taper 2 in per foot above 4 ft", () => {
  const five = computeMaterialStackingLimits({ material: "brick", stack_height_ft: 5 });
  assert.ok(near(five.taper_required_in, (5 - 4) * 2), "5 ft owes (5-4) x 2 = 2 in of taper");
  assert.ok(near(five.taper_required_in, 2), "2 in");
  assert.equal(five.height_ok, true, "5 ft is well under the 7 ft ceiling");
  const seven = computeMaterialStackingLimits({ material: "brick", stack_height_ft: 7 });
  assert.ok(near(seven.taper_required_in, (7 - 4) * 2), "7 ft owes 6 in");
  assert.equal(seven.height_ok, true, "exactly 7 ft is at the ceiling");
  const eight = computeMaterialStackingLimits({ material: "brick", stack_height_ft: 8 });
  assert.equal(eight.height_ok, false, "8 ft exceeds the 7 ft ceiling");
});

test("Brick at or below the 4 ft threshold owes no taper", () => {
  const r = computeMaterialStackingLimits({ material: "brick", stack_height_ft: 4 });
  assert.ok(near(r.taper_required_in, 0), "no taper at 4 ft");
  assert.equal(r.taper_required, false, "threshold not exceeded");
});

test("Block: no height ceiling; half-block taper per tier above 6 ft", () => {
  const r = computeMaterialStackingLimits({ material: "block", stack_height_ft: 10, block_height_in: 8, block_length_in: 16 });
  assert.equal(r.height_ok, null, "no explicit height ceiling for block");
  assert.equal(r.tiers_above_threshold, Math.ceil((10 - 6) * 12 / 8), "tiers above 6 ft = ceil(48/8) = 6");
  assert.ok(near(r.taper_required_in, 6 * (16 / 2)), "6 tiers x half of a 16 in block = 48 in");
  assert.ok(near(r.taper_required_in, 48), "48 in of taper");
});

test("Lumber: 20 ft mechanically, 16 ft where handled manually", () => {
  const mech = computeMaterialStackingLimits({ material: "lumber", stack_height_ft: 18, handled_manually: "no" });
  assert.equal(mech.height_ok, true, "18 ft is within the 20 ft mechanical limit");
  const manual = computeMaterialStackingLimits({ material: "lumber", stack_height_ft: 18, handled_manually: "yes" });
  assert.equal(manual.height_ok, false, "the same 18 ft pile exceeds the 16 ft manual limit");
  const twenty = computeMaterialStackingLimits({ material: "lumber", stack_height_ft: 20, handled_manually: "no" });
  assert.equal(twenty.height_ok, true, "exactly 20 ft mechanically is at the limit");
  const over = computeMaterialStackingLimits({ material: "lumber", stack_height_ft: 22, handled_manually: "no" });
  assert.equal(over.height_ok, false, "22 ft exceeds even the 20 ft mechanical limit");
  assert.ok(near(over.height_over_ft, 2), "2 ft over the 20 ft limit");
});

test("The taper check compares the provided taper against the required", () => {
  const short = computeMaterialStackingLimits({ material: "brick", stack_height_ft: 6, taper_provided_in: 2 });
  assert.ok(near(short.taper_required_in, (6 - 4) * 2), "6 ft owes 4 in");
  assert.equal(short.taper_ok, false, "2 in provided is short of 4 in");
  assert.ok(near(short.taper_shortfall_in, 2), "short by 2 in");
  const ok = computeMaterialStackingLimits({ material: "brick", stack_height_ft: 6, taper_provided_in: 4 });
  assert.equal(ok.taper_ok, true, "4 in meets the requirement");
});

test("A brick stack can be legal in height and still fail on shape", () => {
  const r = computeMaterialStackingLimits({ material: "brick", stack_height_ft: 5, taper_provided_in: 0 });
  assert.equal(r.height_ok, true, "5 ft is under the 7 ft ceiling");
  assert.equal(r.taper_ok, false, "but owes 2 in of taper it does not have");
  assert.equal(r.passes, false, "so the stack fails");
});

test("A bad material, bad manual flag, and non-positive height are refused", () => {
  assert.ok(computeMaterialStackingLimits({ material: "steel", stack_height_ft: 5 }).error, "unknown material refused");
  assert.ok(computeMaterialStackingLimits({ material: "lumber", stack_height_ft: 10, handled_manually: "sometimes" }).error, "bad manual flag refused");
  assert.ok(computeMaterialStackingLimits({ material: "brick", stack_height_ft: 0 }).error, "zero height refused");
});
