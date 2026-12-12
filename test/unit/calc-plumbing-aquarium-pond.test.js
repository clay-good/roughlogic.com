// spec-v2044 pond-liner-size reference values, worked by hand from the liner
// rule side + 2 x depth + 2 x overlap. (spec-v2043 aquarium-volume was cut by
// spec-v2056: a hobby, not a trade.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { computePondLinerSize } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("pond-liner-size: 10 x 8 x 2 ft with 1 ft overlap is 16 x 14 ft", () => {
  const r = computePondLinerSize({ pond_length_ft: 10, pond_width_ft: 8, max_depth_ft: 2, overlap_ft: 1 });
  near(r.liner_length_ft, 16);
  near(r.liner_width_ft, 14);
  near(r.liner_area_sqft, 224);
});
