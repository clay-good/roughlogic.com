// Siding course layout (story pole): value-pin (calc-construction.js).
//
// computeSidingCourseLayout is the story-pole move every siding crew makes:
//   max exposure       = board height - minimum overlap (headlap)
//   courses            = ceil(wall height x 12 / target exposure)
//   adjusted exposure  = (wall height x 12) / courses     (shrink evenly so the top course lands full)
//   sliver avoided     = (wall height x 12) - floor(height x 12 / target) x target
//   starter LF         = wall length
//   total course LF    = courses x wall length
// Only the generic sweeps drove it. The whole-course division and the even-shrink
// geometry are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSidingCourseLayout } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const IN = { wall_height_ft: 9, wall_length_ft: 40, target_exposure_in: 7, board_height_in: 8, min_overlap_in: 1 };

test("Courses = ceil(wall height in inches / target exposure)", () => {
  const r = computeSidingCourseLayout(IN);
  assert.equal(r.courses, Math.ceil(9 * 12 / 7 - 1e-9), "ceil(108 / 7) = ceil(15.43) = 16 courses");
  assert.equal(r.courses, 16);
});

test("Adjusted exposure = wall height (in) / courses, so the top course lands full", () => {
  const r = computeSidingCourseLayout(IN);
  assert.ok(near(r.adjusted_exposure_in, 108 / 16), "108 / 16 = 6.75 in per course");
  assert.ok(near(r.adjusted_exposure_in, 6.75));
  // The adjusted exposure never exceeds the max and never exceeds the target.
  assert.ok(r.adjusted_exposure_in <= r.max_exposure_in + 1e-9, "adjusted <= max exposure");
  assert.ok(r.adjusted_exposure_in <= IN.target_exposure_in + 1e-9, "shrinking never raises the reveal");
});

test("Max exposure = board height - minimum overlap", () => {
  const r = computeSidingCourseLayout(IN);
  assert.equal(r.max_exposure_in, 8 - 1, "8 in board - 1 in headlap = 7 in max exposure");
  assert.equal(r.max_exposure_in, 7);
});

test("Sliver avoided = the stub the raw target would leave at the top", () => {
  const r = computeSidingCourseLayout(IN);
  // floor(108/7) = 15 whole target courses x 7 = 105 in; 108 - 105 = 3 in sliver.
  assert.ok(near(r.sliver_in, 108 - Math.floor(108 / 7 + 1e-9) * 7), "108 - 15 x 7 = 3 in");
  assert.ok(near(r.sliver_in, 3));
});

test("Starter runs the wall length once; course LF = courses x length", () => {
  const r = computeSidingCourseLayout(IN);
  assert.equal(r.starter_lf, 40, "starter strip = 40 ft wall length");
  assert.equal(r.total_course_lf, 16 * 40, "16 courses x 40 ft = 640 LF");
  assert.equal(r.total_course_lf, 640);
});

test("A target that exceeds the board-minus-overlap ceiling is refused", () => {
  assert.ok(computeSidingCourseLayout({ ...IN, target_exposure_in: 8 }).error, "7.x max, 8 in target refused");
  assert.ok(computeSidingCourseLayout({ ...IN, min_overlap_in: 8 }).error, "overlap = board leaves no exposure");
  assert.ok(computeSidingCourseLayout({ ...IN, wall_height_ft: 0 }).error, "zero height refused");
});
