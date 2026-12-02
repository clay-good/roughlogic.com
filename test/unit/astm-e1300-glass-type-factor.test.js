// ASTM E1300 glass type factors: value hold (calc-specialtytrades.js).
//
// GLASS_TYPE_FACTOR holds the glass type factor (GTF) that scales a lite's load
// resistance by how the glass is processed, used to size glass for wind. The
// mutation screen (docs/table-mutation-screen.md) found 2 of its 3 numbers held
// by no test. An over-stated factor over-rates the glass -- a fall/breakage risk.
//
// The expected factors are authored from ASTM E1300 (annealed 1.0, heat-
// strengthened 2.0, fully tempered 4.0), not copied from the code. The table is
// exported, and computeGlassThicknessWind also returns the selected type_factor.

import { test } from "node:test";
import assert from "node:assert/strict";

import { GLASS_TYPE_FACTOR, computeGlassThicknessWind } from "../../calc-specialtytrades.js";

const EXPECTED = { annealed: 1, heat_strengthened: 2, tempered: 4 };

test("ASTM E1300: glass type factors match the standard", () => {
  for (const [type, f] of Object.entries(EXPECTED)) {
    assert.equal(GLASS_TYPE_FACTOR[type].factor, f, type);
  }
});

test("ASTM E1300: the tile uses the same type factor", () => {
  for (const [type, f] of Object.entries(EXPECTED)) {
    const r = computeGlassThicknessWind({ width_ft: 4, height_ft: 5, design_pressure_psf: 20, thickness_in: 0.25, glass_type: type });
    assert.equal(r.type_factor, f, `${type} via computeGlassThicknessWind`);
  }
});

test("ASTM E1300: tempered is strongest, annealed the baseline 1.0", () => {
  assert.equal(GLASS_TYPE_FACTOR.annealed.factor, 1, "annealed is the 1.0 baseline");
  assert.ok(
    GLASS_TYPE_FACTOR.annealed.factor < GLASS_TYPE_FACTOR.heat_strengthened.factor &&
    GLASS_TYPE_FACTOR.heat_strengthened.factor < GLASS_TYPE_FACTOR.tempered.factor,
    "annealed < heat-strengthened < tempered",
  );
});
