// Lap-siding takeoff (squares + board LF): value-pin (calc-construction.js).
//
// computeSidingTakeoff is a takeoff identity:
//   net area  = gross wall area - openings
//   squares   = net x (1 + waste/100) / 100         (a roofing/siding square is 100 sf)
//   board LF  = net / (exposure_in / 12)            (each foot of wall height needs 12/exposure board-ft)
// Only the generic sweeps drove it. The 100-sf square, the waste multiplier, and the
// exposure-to-footage conversion are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSidingTakeoff } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Net area subtracts the openings from the gross wall", () => {
  const r = computeSidingTakeoff({ wall_area_sf: 2000, opening_area_sf: 200, waste_pct: 12, exposure_in: 4 });
  assert.equal(r.net_area_sf, 2000 - 200, "2000 - 200 = 1,800 net sf");
  assert.equal(r.net_area_sf, 1800);
});

test("Squares = net x (1 + waste/100) / 100 (a square is 100 sf)", () => {
  const r = computeSidingTakeoff({ wall_area_sf: 2000, opening_area_sf: 200, waste_pct: 12, exposure_in: 4 });
  assert.ok(near(r.squares, 1800 * 1.12 / 100), "1,800 x 1.12 / 100 = 20.16 squares");
  assert.ok(near(r.squares, 20.16));
});

test("Board LF = net / (exposure/12): a wider reveal covers more wall per board", () => {
  const four = computeSidingTakeoff({ wall_area_sf: 2000, opening_area_sf: 200, waste_pct: 12, exposure_in: 4 });
  assert.ok(near(four.linear_ft, 1800 / (4 / 12)), "1,800 / (4/12) = 5,400 LF at a 4 in reveal");
  assert.ok(near(four.linear_ft, 5400));
  const eight = computeSidingTakeoff({ wall_area_sf: 2000, opening_area_sf: 200, waste_pct: 12, exposure_in: 8 });
  // Doubling the reveal halves the board footage.
  assert.ok(near(eight.linear_ft, four.linear_ft / 2), "8 in reveal -> half the board LF");
});

test("Zero waste gives exactly net/100 squares", () => {
  const r = computeSidingTakeoff({ wall_area_sf: 1500, opening_area_sf: 0, waste_pct: 0, exposure_in: 4 });
  assert.ok(near(r.squares, 1500 / 100), "1,500 sf / 100 = 15 squares at 0% waste");
  assert.ok(near(r.squares, 15));
});

test("Guards: openings cannot meet the wall, exposure and area must be positive", () => {
  assert.ok(computeSidingTakeoff({ wall_area_sf: 2000, opening_area_sf: 2000 }).error, "openings = wall refused");
  assert.ok(computeSidingTakeoff({ wall_area_sf: 0 }).error, "zero wall refused");
  assert.ok(computeSidingTakeoff({ wall_area_sf: 2000, exposure_in: 0 }).error, "zero exposure refused");
  assert.ok(computeSidingTakeoff({ wall_area_sf: 2000, waste_pct: -1 }).error, "negative waste refused");
});
