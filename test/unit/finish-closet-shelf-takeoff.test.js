// Closet rod, shelf and bracket takeoff: value-pin (calc-finish.js).
//
// computeClosetShelfTakeoff: a single-hang wall takes one rod and one shelf; a double-hang wall takes two
//   rods and one shelf (rod_lf = single + 2 x double); shelf_lf = single + double + linen x shelf count.
//   Supports land at each end and every bracket-spacing between: per run = ceil(ft x 12 / spacing) + 1.
//   Only the generic sweeps drove it. The takeoff is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeClosetShelfTakeoff as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const perRun = (ft, spacing) => Math.ceil(ft * 12 / spacing - 1e-9) + 1;

test("6 single, 4 double, 3 linen x 4 shelves, 32 in spacing -> 14 rod lf, 22 shelf lf, 22 brackets", () => {
  const r = compute({ single_hang_ft: 6, double_hang_ft: 4, linen_wall_ft: 3, linen_shelf_count: 4, bracket_spacing_in: 32, stock_length_ft: 8 });
  assert.ok(near(r.rod_lf, 6 + 2 * 4), "single + 2 x double = 14 lf of rod");
  assert.ok(near(r.shelf_lf, 6 + 4 + 3 * 4), "single + double + linen x count = 22 lf of shelf");
  const brackets = perRun(6, 32) + 2 * perRun(4, 32) + 4 * perRun(3, 32);
  assert.equal(r.brackets, brackets, "end + mid supports per run, double counts twice, linen x count");
});

test("Double-hang contributes two rods per wall", () => {
  const single = compute({ single_hang_ft: 10, bracket_spacing_in: 32, stock_length_ft: 8 }).rod_lf;
  const double = compute({ double_hang_ft: 10, bracket_spacing_in: 32, stock_length_ft: 8 }).rod_lf;
  assert.ok(near(double, 2 * single), "10 ft double-hang = 20 lf of rod");
});

test("Guards: negative walls, all walls zero, non-positive spacing/stock", () => {
  assert.ok(compute({ single_hang_ft: -1 }).error, "negative wall refused");
  assert.ok(compute({ single_hang_ft: 0, double_hang_ft: 0, linen_wall_ft: 0 }).error, "no walls refused");
  assert.ok(compute({ single_hang_ft: 6, bracket_spacing_in: 0 }).error, "zero spacing refused");
});
