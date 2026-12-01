// ASME B16.5 flange pressure-temperature ratings: value hold (calc-pipefit.js).
//
// _B16_5_GROUP_1_1 holds the maximum allowable working pressure (psig) for a
// carbon-steel (Material Group 1.1, e.g. A105) flange by class and temperature,
// from ASME B16.5 Table 2-1.1. The mutation screen (docs/table-mutation-screen.md)
// found 38 of its 42 numbers held by no test. An over-stated rating is a
// pressure-boundary failure, so every cell is pinned.
//
// The expected ratings are authored from ASME B16.5 Table 2-1.1, not copied from
// the code (the Class 900 row in particular was wrong until 2026-09-25, when it
// was corrected from a Class-600 scaling to the read-from-table values). The
// table is internal, so each cell is driven through computeFlangeRating, which
// returns mawp_psig and interpolates linearly, so a table temperature returns the
// exact tabulated value. Free summaries are widely published; confirm against the
// standard.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlangeRating } from "../../calc-pipefit.js";

const TEMPS_F = [100, 200, 300, 400, 500, 600, 650];

// ASME B16.5 Table 2-1.1, Material Group 1.1 (psig), rows aligned to TEMPS_F.
const B16_5_GROUP_1_1 = {
  150: [285, 260, 230, 200, 170, 140, 125],
  300: [740, 680, 655, 635, 605, 570, 550],
  600: [1480, 1360, 1310, 1265, 1205, 1135, 1100],
  900: [2220, 2035, 1965, 1900, 1810, 1705, 1650],
  1500: [3705, 3395, 3270, 3170, 3015, 2840, 2745],
  2500: [6170, 5655, 5450, 5280, 5025, 4730, 4575],
};

const CLASSES = [150, 300, 600, 900, 1500, 2500];

const mawp = (flange_class, temp_f) => computeFlangeRating({ flange_class, temp_f }).mawp_psig;

test("ASME B16.5 Group 1.1: every class/temperature rating matches the standard", () => {
  for (const cls of CLASSES) {
    TEMPS_F.forEach((t, i) => {
      assert.equal(mawp(cls, t), B16_5_GROUP_1_1[cls][i], `Class ${cls} at ${t} F`);
    });
  }
  // The iconic anchor: Class 150 carbon steel is 285 psig at 100 F.
  assert.equal(mawp(150, 100), 285);
});

test("ASME B16.5: within a class the rating falls as temperature rises", () => {
  for (const cls of CLASSES) {
    let prev = Infinity;
    for (const t of TEMPS_F) {
      const p = mawp(cls, t);
      assert.ok(p > 0 && p < prev, `Class ${cls} at ${t} F: rating ${p} did not fall below the cooler point (${prev})`);
      prev = p;
    }
  }
});

test("ASME B16.5: at a given temperature the rating rises with flange class", () => {
  for (const t of TEMPS_F) {
    let prev = 0;
    for (const cls of CLASSES) {
      const p = mawp(cls, t);
      assert.ok(p > prev, `at ${t} F: Class ${cls} rating ${p} not greater than the lower class`);
      prev = p;
    }
  }
});
