// ASTM A615 rebar properties: table completeness (calc-construction.js).
//
// REBAR_UNIT_WEIGHTS and REBAR_BAR_DIAMETERS_IN size and weigh reinforcing
// steel in computeRebarSchedule. A mutation screen (docs/table-mutation-screen.md)
// found several of their values held by no test. A wrong unit weight misprices
// and mis-estimates a structural bar schedule; a wrong diameter mis-computes
// bend allowances.
//
// This test drives both tables through computeRebarSchedule and compares to the
// nominal values authored here from ASTM A615 / ACI (not copied from the code).
//   - Unit weight: a 1 ft straight bar, 1 piece -> total_weight_lb == lb/ft.
//   - Diameter: a 90-degree bend with no straight length -> the row's
//     bend_allowance_in == (bend_90 allowance in bar diameters) x diameter. The
//     bend_90 allowance is the code's shop-detailing constant (6 d_b); the
//     assertion pins the diameter (and incidentally that constant).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRebarSchedule } from "../../calc-construction.js";

// ASTM A615 nominal: [size, lb/ft, diameter in].
const A615 = [
  ["#3", 0.376, 0.375],
  ["#4", 0.668, 0.500],
  ["#5", 1.043, 0.625],
  ["#6", 1.502, 0.750],
  ["#7", 2.044, 0.875],
  ["#8", 2.670, 1.000],
  ["#9", 3.400, 1.128],
  ["#10", 4.303, 1.270],
  ["#11", 5.313, 1.410],
];
const BEND_90_DB = 6; // code's bend_90 detailing allowance, in bar diameters

test("ASTM A615: computeRebarSchedule pins every unit weight", () => {
  for (const [size, lbPerFt] of A615) {
    const r = computeRebarSchedule({ rows: [{ size, straight_ft: 1, pieces: 1 }] });
    assert.equal(r.total_weight_lb, lbPerFt, `${size} lb/ft`);
  }
});

test("ASTM A615: computeRebarSchedule pins every bar diameter (via bend allowance)", () => {
  for (const [size, , diaIn] of A615) {
    const r = computeRebarSchedule({ rows: [{ size, straight_ft: 0, pieces: 1, bends: ["bend_90"] }] });
    const expected = BEND_90_DB * diaIn;
    assert.ok(Math.abs(r.detailed[0].bend_allowance_in - expected) < 1e-9, `${size} bend allowance ${r.detailed[0].bend_allowance_in} != ${expected}`);
  }
});
