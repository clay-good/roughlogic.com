// Sheet-metal gauge thickness tables: value hold (calc-fab.js).
//
// _MSG_STEEL_IN is the Manufacturers' Standard Gauge for uncoated steel sheet
// (U.S. Act of March 3, 1893) and _GSG_GALV_IN is the Galvanized Sheet Gauge
// (the same gauge number reads thicker because the published thickness includes
// the zinc coating). The mutation screen (docs/table-mutation-screen.md) found
// 27 of 28 (steel) and all 23 (galvanized) values held by no test. Ordering a
// sheet by the wrong thickness is the classic gauge mistake, so every value is
// pinned.
//
// The expected thicknesses are authored from the published MSG / GSG gauge
// charts, not copied from the code. Both tables are internal, so each gauge is
// driven through the public computeSheetMetalGauge, which returns thickness_in.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSheetMetalGauge } from "../../calc-fab.js";

// Manufacturers' Standard Gauge, uncoated steel (in).
const MSG_STEEL = {
  3: 0.2391, 4: 0.2242, 5: 0.2092, 6: 0.1943, 7: 0.1793, 8: 0.1644, 9: 0.1495,
  10: 0.1345, 11: 0.1196, 12: 0.1046, 13: 0.0897, 14: 0.0747, 15: 0.0673,
  16: 0.0598, 17: 0.0538, 18: 0.0478, 19: 0.0418, 20: 0.0359, 21: 0.0329,
  22: 0.0299, 23: 0.0269, 24: 0.0239, 25: 0.0209, 26: 0.0179, 27: 0.0164,
  28: 0.0149, 29: 0.0135, 30: 0.012,
};
// Galvanized Sheet Gauge (in).
const GSG_GALV = {
  8: 0.1681, 9: 0.1532, 10: 0.1382, 11: 0.1233, 12: 0.1084, 13: 0.0934,
  14: 0.0785, 15: 0.071, 16: 0.0635, 17: 0.0575, 18: 0.0516, 19: 0.0456,
  20: 0.0396, 21: 0.0366, 22: 0.0336, 23: 0.0306, 24: 0.0276, 25: 0.0247,
  26: 0.0217, 27: 0.0202, 28: 0.0187, 29: 0.0172, 30: 0.0157,
};

const thickness = (gauge, material) => computeSheetMetalGauge({ gauge, material }).thickness_in;

test("MSG: uncoated-steel gauge thicknesses match the standard chart", () => {
  for (const [g, t] of Object.entries(MSG_STEEL)) {
    assert.equal(thickness(Number(g), "steel"), t, `steel ${g} ga`);
  }
});

test("GSG: galvanized-steel gauge thicknesses match the standard chart", () => {
  for (const [g, t] of Object.entries(GSG_GALV)) {
    assert.equal(thickness(Number(g), "galvanized"), t, `galvanized ${g} ga`);
  }
});

test("sheet gauge: a higher gauge number is always thinner", () => {
  for (const [table, material] of [[MSG_STEEL, "steel"], [GSG_GALV, "galvanized"]]) {
    const gauges = Object.keys(table).map(Number).sort((a, b) => a - b);
    let prev = Infinity;
    for (const g of gauges) {
      const t = thickness(g, material);
      assert.ok(t < prev, `${material} ${g} ga (${t} in) not thinner than the gauge below`);
      prev = t;
    }
  }
});

test("sheet gauge: galvanized reads thicker than uncoated steel at the same gauge (zinc)", () => {
  // Compare over the gauge range both charts cover (8 .. 30).
  for (let g = 8; g <= 30; g++) {
    if (!(g in MSG_STEEL) || !(g in GSG_GALV)) continue;
    assert.ok(
      thickness(g, "galvanized") > thickness(g, "steel"),
      `${g} ga: galvanized should exceed uncoated steel`,
    );
  }
});
