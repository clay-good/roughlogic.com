// Emergency-escape window well (IRC R310.4): value-pin (calc-construction.js).
//
// computeEgressWindowWell screens a window well against IRC R310.4: at least
// 9 sq ft of horizontal area with a minimum horizontal projection AND width of
// 36 in, a permanently affixed ladder where the depth exceeds 44 in (inside width
// >= 12 in, projection >= 3 in from the wall, vertical spacing <= 18 in o.c.), and
// the escape opening must be able to fully open. Only the generic sweeps drove it.
// Every dimension is the IRC R310.4 value, authored here from the code text, not
// read from the module.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEgressWindowWell } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Area = width x projection / 144, with a 9 sq ft floor", () => {
  const r = computeEgressWindowWell({ well_width_in: 36, well_projection_in: 36, well_depth_in: 40 });
  assert.ok(near(r.area_sf, (36 * 36) / 144), "36 x 36 / 144 = 9 sq ft");
  assert.ok(near(r.area_sf, 9), "9 sq ft");
  assert.ok(near(r.required_area_sf, 9), "required area = 9 sq ft");
  assert.equal(r.area_ok, true, "exactly 9 sq ft meets the floor");
});

test("The 36 x 36 minimums are exactly tangent to 9 sq ft (smallest well is square)", () => {
  const r = computeEgressWindowWell({ well_width_in: 36, well_projection_in: 36, well_depth_in: 40 });
  assert.equal(r.tangent, true, "36 x 36 = 9 sq ft precisely");
  // A well wider than 36 but shallower than 36 fails the dimension even if the
  // area is met, because 36 in is a hard minimum on BOTH sides.
  const wideShallow = computeEgressWindowWell({ well_width_in: 60, well_projection_in: 24, well_depth_in: 40 });
  assert.ok(near(wideShallow.area_sf, (60 * 24) / 144), "60 x 24 = 10 sq ft, over the area floor");
  assert.equal(wideShallow.projection_ok, false, "but the 24 in projection is under the 36 in minimum");
  assert.equal(wideShallow.passes, false, "so it fails despite the area");
});

test("The partner dimension each side needs is floored at 36 in", () => {
  const r = computeEgressWindowWell({ well_width_in: 24, well_projection_in: 72, well_depth_in: 40 });
  assert.ok(near(r.projection_needed_in, Math.max(36, 9 * 144 / 24)), "at 24 in wide, projection must reach 54 in");
  assert.ok(near(r.projection_needed_in, 54), "54 in");
  assert.ok(near(r.width_needed_in, Math.max(36, 9 * 144 / 72)), "at 72 in projection, width floored at 36 in");
  assert.ok(near(r.width_needed_in, 36), "36 in, not 18");
});

test("A ladder is required only where the depth exceeds 44 in", () => {
  const shallow = computeEgressWindowWell({ well_width_in: 36, well_projection_in: 36, well_depth_in: 44 });
  assert.equal(shallow.ladder_required, false, "exactly 44 in does not yet require a ladder");
  const deep = computeEgressWindowWell({ well_width_in: 36, well_projection_in: 36, well_depth_in: 45 });
  assert.equal(deep.ladder_required, true, "over 44 in requires a ladder");
});

test("Ladder rungs: >= 12 in inside width, >= 3 in projection, <= 18 in vertical spacing", () => {
  const good = computeEgressWindowWell({ well_width_in: 36, well_projection_in: 36, well_depth_in: 60, has_ladder: "yes", ladder_inside_width_in: 12, ladder_projection_in: 3, ladder_spacing_in: 18 });
  assert.equal(good.ladder_width_ok, true, "12 in inside width meets the minimum");
  assert.equal(good.ladder_proj_ok, true, "3 in projection meets the minimum");
  assert.equal(good.ladder_spacing_ok, true, "18 in spacing is at the maximum");
  const bad = computeEgressWindowWell({ well_width_in: 36, well_projection_in: 36, well_depth_in: 60, has_ladder: "yes", ladder_inside_width_in: 11, ladder_projection_in: 2, ladder_spacing_in: 19 });
  assert.equal(bad.ladder_width_ok, false, "11 in is under the 12 in width");
  assert.equal(bad.ladder_proj_ok, false, "2 in is under the 3 in projection");
  assert.equal(bad.ladder_spacing_ok, false, "19 in exceeds the 18 in spacing");
});

test("A deep well with no ladder fails; a fully-opening requirement must be met", () => {
  const noLadder = computeEgressWindowWell({ well_width_in: 36, well_projection_in: 36, well_depth_in: 60, has_ladder: "no" });
  assert.equal(noLadder.passes, false, "60 in deep with no ladder fails");
  const wontOpen = computeEgressWindowWell({ well_width_in: 36, well_projection_in: 36, well_depth_in: 40, opening_fully_opens: "no" });
  assert.equal(wontOpen.passes, false, "a well that blocks the sash fails regardless of area");
});

test("Non-positive well dimensions are refused", () => {
  assert.ok(computeEgressWindowWell({ well_width_in: 0, well_projection_in: 36, well_depth_in: 40 }).error, "zero width refused");
  assert.ok(computeEgressWindowWell({ well_width_in: 36, well_projection_in: 0, well_depth_in: 40 }).error, "zero projection refused");
  assert.ok(computeEgressWindowWell({ well_width_in: 36, well_projection_in: 36, well_depth_in: 0 }).error, "zero depth refused");
});
