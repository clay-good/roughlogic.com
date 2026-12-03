// Silt-fence tributary area and slope-length check: value-pin (calc-earthwork.js).
//
// computeSiltFenceDrainage: the quarter-acre-per-100-ft guideline is 400 ft of fence per acre, so
//   required fence = tributary acres x 400 and the max area a fence serves = length / 400. The slope
//   check compares slope length to the max. Only the generic sweeps drove it. The 400 ft/ac guideline
//   is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSiltFenceDrainage } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1 ac tributary, 400 ft fence, 80 ft slope (100 max) -> required 400 ft, 1 ac max, both OK", () => {
  const r = computeSiltFenceDrainage({ tributary_area_ac: 1, fence_length_ft: 400, slope_length_ft: 80, max_slope_length_ft: 100 });
  assert.equal(r.required_fence_len_ft, 400, "tributary x 400 ft/ac");
  assert.equal(r.max_area_ac, 1, "fence / 400");
  assert.equal(r.length_adequate, true, "400 >= 400 required");
  assert.equal(r.slope_ok, true, "80 <= 100 max");
});

test("An under-length fence or an over-long slope is flagged", () => {
  const shortFence = computeSiltFenceDrainage({ tributary_area_ac: 2, fence_length_ft: 400, slope_length_ft: 80 });
  assert.equal(shortFence.required_fence_len_ft, 800, "2 ac needs 800 ft");
  assert.equal(shortFence.length_adequate, false, "400 < 800");
  const steep = computeSiltFenceDrainage({ tributary_area_ac: 1, fence_length_ft: 400, slope_length_ft: 120, max_slope_length_ft: 100 });
  assert.equal(steep.slope_ok, false, "120 > 100 max");
});

test("Guards: non-positive tributary/fence/slope/max-slope", () => {
  assert.ok(computeSiltFenceDrainage({ tributary_area_ac: 0, fence_length_ft: 400, slope_length_ft: 80 }).error, "zero tributary refused");
  assert.ok(computeSiltFenceDrainage({ tributary_area_ac: 1, fence_length_ft: 0, slope_length_ft: 80 }).error, "zero fence refused");
  assert.ok(computeSiltFenceDrainage({ tributary_area_ac: 1, fence_length_ft: 400, slope_length_ft: 0 }).error, "zero slope refused");
});
