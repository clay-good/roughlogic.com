// Draught Beer Quality Manual line resistance: value-pin + balance formula
// (calc-kitchen.js).
//
// BEER_LINE_RESISTANCE gives the restriction (psi/ft) of each beer-line tubing,
// and computeDraftBeerLineBalance solves the DBQM balance line = (P - 0.5*rise -
// tower) / R. The mutation screen (docs/table-mutation-screen.md) found these held
// by no test. The vinyl rows and the 3/16" barrier are the published DBQM Table
// 4.1 values (value-pinned); the finer barrier rows vary by source, so those are
// shape-held. A wrong restriction mis-balances the pour (foamy or flat).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDraftBeerLineBalance } from "../../calc-kitchen.js";

const R = (tubing_type) =>
  computeDraftBeerLineBalance({ applied_pressure_psi: 12, rise_ft: 0, tubing_type }).resistance_psi_per_ft;

test("DBQM Table 4.1: the vinyl line resistances match the manual", () => {
  // 3/16 in vinyl 3.0, 1/4 in 0.85, 5/16 in 0.4 psi/ft.
  assert.equal(R("vinyl_316"), 3.0, "3/16 in vinyl");
  assert.equal(R("vinyl_14"), 0.85, "1/4 in vinyl");
  assert.equal(R("vinyl_516"), 0.4, "5/16 in vinyl");
  // 3/16 in barrier (polyethylene) 2.2 psi/ft.
  assert.equal(R("barrier_316"), 2.2, "3/16 in barrier");
});

test("DBQM: resistance falls as the line gets larger, and vinyl is more restrictive than barrier of the same bore", () => {
  assert.ok(R("vinyl_316") > R("vinyl_14"), "3/16 > 1/4 vinyl");
  assert.ok(R("vinyl_14") > R("vinyl_516"), "1/4 > 5/16 vinyl");
  assert.ok(R("barrier_316") > R("barrier_14"), "3/16 > 1/4 barrier");
  assert.ok(R("barrier_14") > R("barrier_516"), "1/4 > 5/16 barrier");
  assert.ok(R("barrier_516") > R("barrier_38"), "5/16 > 3/8 barrier");
  // Same 3/16 bore: vinyl more restrictive than barrier.
  assert.ok(R("vinyl_316") > R("barrier_316"), "vinyl 3/16 > barrier 3/16");
});

test("DBQM balance: line length = (pressure - 0.5*rise - tower) / R", () => {
  // 12 psi applied, 4 ft rise, no tower, 3/16 vinyl (R=3.0): (12 - 2 - 0)/3 = 3.333 ft.
  const r = computeDraftBeerLineBalance({ applied_pressure_psi: 12, rise_ft: 4, tubing_type: "vinyl_316", fixture_psi: 0 });
  assert.ok(!r.error, r.error);
  assert.ok(Math.abs(r.line_length_ft - (12 - 0.5 * 4) / 3.0) < 1e-9, `${r.line_length_ft}`);
  // The 0.5 psi/ft rise term: raising the rise by 2 ft removes exactly 1 psi of
  // budget, i.e. 1/R feet of line.
  const r2 = computeDraftBeerLineBalance({ applied_pressure_psi: 12, rise_ft: 6, tubing_type: "vinyl_316", fixture_psi: 0 });
  assert.ok(Math.abs((r.line_length_ft - r2.line_length_ft) - 1 / 3.0) < 1e-9, "0.5 psi/ft rise");
  // A tower/fixture resistance subtracts directly.
  const r3 = computeDraftBeerLineBalance({ applied_pressure_psi: 12, rise_ft: 4, tubing_type: "vinyl_316", fixture_psi: 3 });
  assert.ok(Math.abs(r3.line_length_ft - (12 - 2 - 3) / 3.0) < 1e-9, "tower subtracts");
});

test("DBQM: when the pressure cannot overcome the rise plus tower, no positive line balances it", () => {
  const r = computeDraftBeerLineBalance({ applied_pressure_psi: 2, rise_ft: 10, tubing_type: "vinyl_316", fixture_psi: 0 });
  assert.equal(r.balanced, false, "2 psi cannot lift a 10 ft rise (5 psi)");
  assert.ok(computeDraftBeerLineBalance({ applied_pressure_psi: 12, rise_ft: 0, tubing_type: "garden_hose" }).error, "unknown tubing refused");
});
