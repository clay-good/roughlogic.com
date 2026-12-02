// Modular masonry coursing (BIA / NCMA dimensioning): value-pin (calc-construction.js).
//
// computeMasonryCoursing is the first-principles coursing relation: course height
// = unit height + one bed joint, courses = round(target / course), built height =
// courses * course, off-module = target - built, and on-module when |off| < 1/16 in.
// Only the generic bounds sweeps drove it; no test pinned the values. These are the
// modular-coursing relations (CMU 7.625 + 0.375 = 8.0 in), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMasonryCoursing } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("CMU to 96 in: twelve 8-inch courses land exactly on module", () => {
  const r = computeMasonryCoursing({ target_in: 96, unit_in: 7.625, joint_in: 0.375 });
  assert.ok(near(r.course_in, 8.0), "course = 7.625 + 0.375 = 8.0 in");
  assert.equal(r.courses, 12, "round(96/8) = 12 courses");
  assert.ok(near(r.built_in, 96), "built = 12 * 8 = 96 in");
  assert.ok(near(r.off_in, 0), "off-module = 0");
  assert.equal(r.on_module, true, "lands on a course");
});

test("Course = unit + joint, courses = round(target/course), built = courses*course", () => {
  const r = computeMasonryCoursing({ target_in: 50, unit_in: 7.625, joint_in: 0.375 });
  assert.ok(near(r.course_in, 8.0), "course 8.0");
  assert.equal(r.courses, Math.round(50 / 8), "round(50/8) = 6");
  assert.ok(near(r.built_in, r.courses * 8.0), "built = courses * course");
  assert.ok(near(r.off_in, 50 - r.courses * 8.0), "off = target - built = 50 - 48 = 2");
});

test("Modular brick: three courses make 8 inches", () => {
  const r = computeMasonryCoursing({ target_in: 8, unit_in: 2.25, joint_in: 0.4167 });
  assert.ok(near(r.course_in, 2.25 + 0.4167), "brick course = 2.6667 in");
  assert.equal(r.courses, 3, "three brick courses to 8 in");
  assert.ok(Math.abs(r.off_in) < 0.0625, "within a 1/16 in of module");
  assert.equal(r.on_module, true, "3-course brick module lands on 8 in");
});

test("A target 2 in off a course reads off-module with the signed miss", () => {
  const r = computeMasonryCoursing({ target_in: 94, unit_in: 7.625, joint_in: 0.375 });
  assert.equal(r.courses, 12, "round(94/8) = 12");
  assert.ok(near(r.off_in, 94 - 96), "off = -2 in (target sits below the nearest course)");
  assert.equal(r.on_module, false, "2 in off is not on module");
});

test("The on-module tolerance is 1/16 in", () => {
  // off 0.04 in -> on module; off 0.10 in -> off module
  assert.equal(computeMasonryCoursing({ target_in: 96.04, unit_in: 7.625, joint_in: 0.375 }).on_module, true, "0.04 in off is within 1/16");
  assert.equal(computeMasonryCoursing({ target_in: 96.10, unit_in: 7.625, joint_in: 0.375 }).on_module, false, "0.10 in off exceeds 1/16");
});

test("Non-positive dimensions are refused", () => {
  assert.ok(computeMasonryCoursing({ target_in: 0, unit_in: 7.625, joint_in: 0.375 }).error, "zero target refused");
  assert.ok(computeMasonryCoursing({ target_in: 96, unit_in: 0, joint_in: 0.375 }).error, "zero unit refused");
  assert.ok(computeMasonryCoursing({ target_in: 96, unit_in: 7.625, joint_in: 0 }).error, "zero joint refused");
});
