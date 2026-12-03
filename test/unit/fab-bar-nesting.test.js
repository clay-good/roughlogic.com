// Mixed-length bar nesting (first-fit-decreasing cutting stock): value-pin (calc-fab.js).
//
// computeBarNesting: usable = stock - end trim; pieces packed longest-first into the first stick with
//   room; kerf charged per CUT, so a stick of n pieces takes n-1 kerfs and total kerf = (total pieces -
//   sticks) x kerf; stock bought = piece + kerf + trim + drop. Only the generic sweeps drove it. The
//   FFD invariants are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBarNesting as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Four 50 in pieces, 240 in stock, 0.125 kerf, no trim -> 1 stick, 3 kerfs, 83.33% yield", () => {
  const r = compute({ cut_list: "50,4", stock_length_in: 240, kerf_in: 0.125, end_trim_in: 0 });
  assert.equal(r.sticks, 1, "4 x 50 + 3 x 0.125 = 200.375 <= 240 -> one stick");
  assert.equal(r.total_pieces, 4);
  assert.ok(near(r.total_piece_in, 200), "4 x 50 in of finished part");
  assert.ok(near(r.total_kerf_in, (4 - 1) * 0.125), "(pieces - sticks) x kerf = 0.375 in");
  assert.ok(near(r.total_drop_in, 240 - 200 - 0.375), "39.625 in drop");
  assert.ok(near(r.yield_pct, 200 / 240 * 100), "83.33% yield");
});

test("Two pieces that cannot share a stick open a second stick", () => {
  const r = compute({ cut_list: "130,2", stock_length_in: 240, kerf_in: 0.125, end_trim_in: 0 });
  assert.equal(r.sticks, 2, "130 + 130 + kerf > 240 -> two sticks");
  assert.ok(near(r.total_kerf_in, 0), "one piece per stick -> no cuts between pieces");
});

test("The kerf and material-balance invariants hold on a mixed list", () => {
  const r = compute({ cut_list: "62,4\n38,6\n27,9\n14.5,12", stock_length_in: 240, kerf_in: 0.125, end_trim_in: 1 });
  assert.ok(near(r.total_kerf_in, (r.total_pieces - r.sticks) * 0.125), "total kerf = (pieces - sticks) x kerf");
  assert.ok(near(r.total_stock_in, r.total_piece_in + r.total_kerf_in + r.total_trim_in + r.total_drop_in), "stock = part + kerf + trim + drop");
  assert.ok(near(r.total_trim_in, r.sticks * 1), "1 in trim per stick");
  assert.ok(r.sticks >= r.theoretical_min_sticks, "FFD never beats the material lower bound");
});

test("Guards: empty list, malformed line, piece longer than the usable stick, bad quantity", () => {
  assert.ok(compute({ cut_list: "", stock_length_in: 240 }).error, "empty list refused");
  assert.ok(compute({ cut_list: "50", stock_length_in: 240 }).error, "line without a quantity refused");
  assert.ok(compute({ cut_list: "300,1", stock_length_in: 240 }).error, "piece longer than usable refused");
  assert.ok(compute({ cut_list: "50,2.5", stock_length_in: 240 }).error, "fractional quantity refused");
  assert.ok(compute({ cut_list: "50,4", stock_length_in: 240, end_trim_in: 240 }).error, "trim consuming the stick refused");
});
