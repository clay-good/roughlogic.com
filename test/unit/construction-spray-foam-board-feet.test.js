// Spray foam board-feet / set count: value-pin (calc-construction.js).
//
// computeSprayFoamBoardFeet converts an area and applied thickness into board-feet
// (a board-foot is one square foot one inch thick, so board-feet = area x
// thickness), then counts foam sets = ceil(board-feet x (1 + waste/100) / set
// yield), with a default closed-cell yield of 4,800 board-feet and a 10% waste
// allowance. Only the generic sweeps drove it. The board-foot definition and the
// waste/yield arithmetic are authored here from first principles, not read from the
// code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSprayFoamBoardFeet } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Board-feet = area x thickness (one sq ft one inch thick)", () => {
  const r = computeSprayFoamBoardFeet({ area_sf: 2000, thickness_in: 3, yield_bd_ft_per_set: 4800, waste_pct: 10 });
  assert.ok(near(r.board_feet, 2000 * 3), "2000 sf x 3 in = 6000 bd-ft");
  assert.ok(near(r.board_feet, 6000), "6000 bd-ft");
});

test("Sets = ceil(board-feet x (1 + waste/100) / yield)", () => {
  const r = computeSprayFoamBoardFeet({ area_sf: 2000, thickness_in: 3, yield_bd_ft_per_set: 4800, waste_pct: 10 });
  assert.equal(r.sets, Math.ceil(6000 * 1.1 / 4800), "ceil(6600/4800) = ceil(1.375) = 2 sets");
  assert.equal(r.sets, 2, "2 sets");
});

test("The 10% waste pushes the order up a set at the margin", () => {
  // 4800 bd-ft of foam exactly fills one set with no waste, but 10% waste needs two.
  const noWaste = computeSprayFoamBoardFeet({ area_sf: 1600, thickness_in: 3, yield_bd_ft_per_set: 4800, waste_pct: 0 });
  assert.ok(near(noWaste.board_feet, 4800), "4800 bd-ft");
  assert.equal(noWaste.sets, 1, "exactly one set with no waste");
  const withWaste = computeSprayFoamBoardFeet({ area_sf: 1600, thickness_in: 3, yield_bd_ft_per_set: 4800, waste_pct: 10 });
  assert.equal(withWaste.sets, Math.ceil(4800 * 1.1 / 4800), "10% waste -> ceil(1.1) = 2 sets");
  assert.equal(withWaste.sets, 2, "2 sets");
  // The waste multiplier is exactly 1 + pct/100: at 4,200 bd-ft a 10% allowance
  // (4,620, one set) stays below two, where a doubled-rate multiplier would tip it.
  const margin = computeSprayFoamBoardFeet({ area_sf: 1400, thickness_in: 3, yield_bd_ft_per_set: 4800, waste_pct: 10 });
  assert.ok(near(margin.board_feet, 4200), "4,200 bd-ft");
  assert.equal(margin.sets, Math.ceil(4200 * 1.1 / 4800), "ceil(4620/4800) = 1 set at a true 10%");
  assert.equal(margin.sets, 1, "1 set");
});

test("The defaults are a 4,800 bd-ft set and 10% waste, pinned at a set boundary", () => {
  // 1600 sf x 3 in = 4,800 bd-ft = exactly one set with NO waste. The 10% default
  // waste tips it to two, and the 4,800 default yield is what 4,800 bd-ft just fills,
  // so omitting both must still give 2 (a wrong default flips this integer).
  const def = computeSprayFoamBoardFeet({ area_sf: 1600, thickness_in: 3 });
  assert.ok(near(def.board_feet, 4800), "4,800 bd-ft");
  assert.equal(def.sets, 2, "default 10% waste over the default 4,800 yield -> 2 sets");
});

test("Board-feet scales with both area and thickness", () => {
  const base = computeSprayFoamBoardFeet({ area_sf: 2000, thickness_in: 3, yield_bd_ft_per_set: 4800, waste_pct: 0 });
  const dblArea = computeSprayFoamBoardFeet({ area_sf: 4000, thickness_in: 3, yield_bd_ft_per_set: 4800, waste_pct: 0 });
  const dblThick = computeSprayFoamBoardFeet({ area_sf: 2000, thickness_in: 6, yield_bd_ft_per_set: 4800, waste_pct: 0 });
  assert.ok(near(dblArea.board_feet, 2 * base.board_feet), "double area doubles board-feet");
  assert.ok(near(dblThick.board_feet, 2 * base.board_feet), "double thickness doubles board-feet");
});

test("Non-positive inputs and negative waste are refused", () => {
  assert.ok(computeSprayFoamBoardFeet({ area_sf: 0, thickness_in: 3 }).error, "zero area refused");
  assert.ok(computeSprayFoamBoardFeet({ area_sf: 2000, thickness_in: 0 }).error, "zero thickness refused");
  assert.ok(computeSprayFoamBoardFeet({ area_sf: 2000, thickness_in: 3, yield_bd_ft_per_set: 0 }).error, "zero yield refused");
  assert.ok(computeSprayFoamBoardFeet({ area_sf: 2000, thickness_in: 3, waste_pct: -5 }).error, "negative waste refused");
});
