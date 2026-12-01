// ASTM A615 rebar tables, second set of consumers (calc-construction.js).
//
// _V430_REBAR_UNIT_WT backs computeRebarWeightTakeoff (and carries the large
// #14/#18 bars the earlier schedule table omits); _REBAR_DB_IN backs
// computeRebarLapSplice. A mutation screen (docs/table-mutation-screen.md)
// found several of their values held by no test. A wrong unit weight misprices
// a bill of material; a wrong diameter mis-computes a lap splice length.
//
// Values authored here from ASTM A615, not copied from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRebarWeightTakeoff, computeRebarLapSplice } from "../../calc-construction.js";

// ASTM A615 nominal unit weight (lb/ft), by bar number (no "#" in this table).
const UNIT_WT = {
  "3": 0.376, "4": 0.668, "5": 1.043, "6": 1.502, "7": 2.044, "8": 2.670,
  "9": 3.400, "10": 4.303, "11": 5.313, "14": 7.65, "18": 13.60,
};

test("ASTM A615: computeRebarWeightTakeoff pins every unit weight (incl. #14, #18)", () => {
  for (const [size, lbPerFt] of Object.entries(UNIT_WT)) {
    const r = computeRebarWeightTakeoff({ bar_size: size, total_len_ft: 1 });
    assert.ok(!r.error, `#${size}: ${r.error || "ok"}`);
    assert.equal(r.unit_wt, lbPerFt, `#${size} lb/ft`);
  }
});

// ASTM A615 nominal bar diameter (in), by bar designation ("#N").
const DB_IN = {
  "#3": 0.375, "#4": 0.5, "#5": 0.625, "#6": 0.75, "#7": 0.875,
  "#8": 1.0, "#9": 1.128, "#10": 1.270, "#11": 1.410,
};

test("ASTM A615: computeRebarLapSplice pins every bar diameter", () => {
  for (const [size, dia] of Object.entries(DB_IN)) {
    const r = computeRebarLapSplice({ bar_size: size, lap_factor: 48, min_lap_in: 12 });
    assert.ok(!r.error, `${size}: ${r.error || "ok"}`);
    assert.equal(r.db, dia, `${size} diameter`);
  }
});
