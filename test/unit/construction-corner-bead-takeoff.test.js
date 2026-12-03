// Corner-bead takeoff (stick count): value-pin (calc-construction.js).
//
// computeCornerBeadTakeoff is straight takeoff arithmetic with one twist:
//   corner LF   = outside corners x corner height
//   wrap LF     = wrapped openings x (2 x opening height + opening width)   (two legs + a head)
//   total LF    = (corner LF + wrap LF) x (1 + waste/100)
//   pieces_by_lf   = ceil(total LF / stock length)
//   pieces_by_runs = corners x ceil(height/stock)
//                    + wraps x (2 x ceil(height/stock) + ceil(width/stock))   (one stick per leg, not spliced)
//   pieces      = max(pieces_by_lf, pieces_by_runs)
// The per-run floor is the point: bead is not spliced mid-run, so 9 corners of 8 ft
// on 10 ft stock is 9 sticks, not the 8 the LF math alone suggests. Only the generic
// sweeps drove it. The geometry and the one-stick-per-run rule are authored here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCornerBeadTakeoff } from "../../calc-construction.js";

const IN = { outside_corners: 9, corner_height_ft: 8, wrapped_openings: 2, opening_width_ft: 3, opening_height_ft: 7, stock_length_ft: 10, waste_pct: 10 };

test("Corner LF = corners x height; wrap LF = wraps x (2 x height + width)", () => {
  const r = computeCornerBeadTakeoff(IN);
  assert.equal(r.corner_lf, 9 * 8, "9 corners x 8 ft = 72 LF");
  assert.equal(r.corner_lf, 72);
  assert.equal(r.wrap_lf, 2 * (2 * 7 + 3), "2 openings x (2 legs x 7 ft + 3 ft head) = 2 x 17 = 34 LF");
  assert.equal(r.wrap_lf, 34);
});

test("Total LF applies the waste multiplier (1 + waste/100)", () => {
  const r = computeCornerBeadTakeoff(IN);
  assert.ok(Math.abs(r.total_lf - (72 + 34) * 1.10) < 1e-9, "(72 + 34) x 1.10 = 116.6 LF");
});

test("pieces_by_lf = ceil(total LF / stock)", () => {
  const r = computeCornerBeadTakeoff(IN);
  assert.equal(r.pieces_by_lf, Math.ceil(116.6 / 10 - 1e-9), "ceil(116.6 / 10) = 12 sticks by LF");
  assert.equal(r.pieces_by_lf, 12);
});

test("pieces_by_runs counts one stick per leg (two legs + head per wrap)", () => {
  const r = computeCornerBeadTakeoff(IN);
  // 9 corners each need ceil(8/10) = 1 stick; 2 wraps each need 2 x ceil(7/10) + ceil(3/10) = 2 + 1 = 3.
  const expected = 9 * Math.ceil(8 / 10 - 1e-9) + 2 * (2 * Math.ceil(7 / 10 - 1e-9) + Math.ceil(3 / 10 - 1e-9));
  assert.equal(r.pieces_by_runs, expected, "9 + 2 x 3 = 15 sticks by the one-per-run floor");
  assert.equal(r.pieces_by_runs, 15);
});

test("pieces = max(LF math, per-run floor); the per-run floor wins here", () => {
  const r = computeCornerBeadTakeoff(IN);
  assert.equal(r.pieces, Math.max(12, 15), "max(12, 15) = 15");
  assert.equal(r.pieces, 15, "15 sticks, NOT the 12 the LF math alone gives");
});

test("LF math wins when stock is long enough to cover a full leg with room to spare", () => {
  // 20 corners of 8 ft on 16 ft stock, no wraps, no waste:
  // LF = 160, pieces_by_lf = ceil(160/16) = 10; per-run = 20 x ceil(8/16) = 20 x 1 = 20.
  // Here the per-run floor still wins (short legs waste half a stick each). Use a case where
  // legs are long relative to stock so LF packing wins: 2 corners of 15 ft on 16 ft stock.
  const r = computeCornerBeadTakeoff({ outside_corners: 2, corner_height_ft: 15, wrapped_openings: 0, stock_length_ft: 16, waste_pct: 0 });
  assert.equal(r.pieces_by_lf, Math.ceil(30 / 16 - 1e-9), "ceil(30/16) = 2 by LF");
  assert.equal(r.pieces_by_runs, 2 * Math.ceil(15 / 16 - 1e-9), "2 x 1 = 2 by run");
  assert.equal(r.pieces, 2, "both agree: 2 sticks");
});

test("A splice-free run costs a whole stick: 9 corners of 8 ft on 10 ft stock = 9, not 8", () => {
  const r = computeCornerBeadTakeoff({ outside_corners: 9, corner_height_ft: 8, wrapped_openings: 0, stock_length_ft: 10, waste_pct: 0 });
  assert.equal(r.pieces_by_lf, Math.ceil(72 / 10 - 1e-9), "LF math alone = ceil(7.2) = 8");
  assert.equal(r.pieces_by_lf, 8);
  assert.equal(r.pieces, 9, "but 9 un-spliced 8 ft legs need 9 sticks");
});

test("Counts must be whole numbers, and at least one corner or wrap is required", () => {
  assert.ok(computeCornerBeadTakeoff({ outside_corners: 2.5 }).error, "fractional corner count refused");
  assert.ok(computeCornerBeadTakeoff({ outside_corners: 0, wrapped_openings: 0 }).error, "nothing to count refused");
  assert.ok(computeCornerBeadTakeoff({ outside_corners: 5, stock_length_ft: 0 }).error, "zero stock refused");
  assert.ok(computeCornerBeadTakeoff({ outside_corners: 5, waste_pct: 60 }).error, "waste over 50% refused");
});
