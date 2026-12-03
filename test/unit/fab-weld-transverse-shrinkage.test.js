// Transverse weld shrinkage (Blodgett): value-pin (calc-fab.js).
//
// computeWeldTransverseShrinkage: shrink per weld = 0.2 x weld area / thickness + 0.05 x root opening;
//   total = per weld x count (Blodgett, Design of Welded Structures). Only the generic sweeps drove it.
//   The relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWeldTransverseShrinkage as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.10 in2 weld, 0.5 in plate, closed root, 3 welds -> 0.04 in each, 0.12 in total", () => {
  const r = compute({ weld_area_in2: 0.10, thickness_in: 0.5, weld_count: 3, root_opening_in: 0 });
  assert.ok(near(r.shrink_per_weld_in, 0.2 * 0.10 / 0.5 + 0.05 * 0), "0.2 A/t + 0.05 d = 0.04 in");
  assert.ok(near(r.total_shrink_in, 0.04 * 3), "per weld x count = 0.12 in");
  assert.ok(near(r.recommended_preset_in, r.total_shrink_in), "pre-set = total shrink");
});

test("A root opening adds 0.05 x d to each weld", () => {
  const r = compute({ weld_area_in2: 0.10, thickness_in: 0.5, weld_count: 1, root_opening_in: 0.25 });
  assert.ok(near(r.shrink_per_weld_in, 0.2 * 0.10 / 0.5 + 0.05 * 0.25), "0.04 + 0.0125 = 0.0525 in");
});

test("Guards: non-positive area/thickness, count below 1, negative root", () => {
  assert.ok(compute({ weld_area_in2: 0, thickness_in: 0.5, weld_count: 3 }).error, "zero area refused");
  assert.ok(compute({ weld_area_in2: 0.10, thickness_in: 0, weld_count: 3 }).error, "zero thickness refused");
  assert.ok(compute({ weld_area_in2: 0.10, thickness_in: 0.5, weld_count: 0 }).error, "count 0 refused");
  assert.ok(compute({ weld_area_in2: 0.10, thickness_in: 0.5, weld_count: 1, root_opening_in: -1 }).error, "negative root refused");
});
