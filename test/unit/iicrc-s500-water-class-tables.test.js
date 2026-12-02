// IICRC S500 water-class restoration factors: value hold (calc-restoration.js).
//
// IICRC_LGR_FT3_PER_PINT_BY_CLASS is the LGR dehumidifier sizing factor (cubic
// feet per AHAM pint) by water class, and WATER_CLASS_LOAD_GAL_FT2 is the
// evaporation load (gallons per ft^2) by class. The mutation screen
// (docs/table-mutation-screen.md) found 3 of 4 of each held by no test. A wrong
// factor under- or over-sizes the drying equipment.
//
// The expected values are authored from the IICRC S500 factors, not copied from
// the code: the LGR factors (Class 1 = 100, 2 = 50, 3 = 40, 4 = 40 ft^3/pint)
// match the IICRC's own Imperial recommendation chart, and the evaporation loads
// (0.02, 0.04, 0.08, 0.10 gal/ft^2) rise with the water class. Both tables are
// internal, so they are driven through their public compute functions.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDehumidifierSize, computeEvaporationLoad } from "../../calc-restoration.js";

// IICRC LGR factor (ft^3 per AHAM pint) by class.
const LGR_FACTOR = { 1: 100, 2: 50, 3: 40, 4: 40 };
// IICRC evaporation load (gal/ft^2) by class.
const EVAP_LOAD = { 1: 0.02, 2: 0.04, 3: 0.08, 4: 0.1 };

// Dehu: aham_pints_per_day = room_cubic_feet / factor, so factor is recoverable.
const lgrFactor = (water_class) => {
  const r = computeDehumidifierSize({ room_cubic_feet: 10000, water_class: String(water_class) });
  return 10000 / r.aham_pints_per_day;
};
const evapFactor = (water_class) =>
  computeEvaporationLoad({ area_ft2: 1000, water_class }).load_factor_used;

test("IICRC S500: LGR dehumidifier factors match the standard chart", () => {
  for (const [cls, f] of Object.entries(LGR_FACTOR)) {
    assert.equal(lgrFactor(cls), f, `class ${cls} LGR factor`);
  }
});

test("IICRC S500: a wetter class never needs more cubic feet per pint (more capacity)", () => {
  // Class 1 (driest) spreads capacity over the most volume; wetter classes need
  // the same or more capacity, so the ft^3/pint factor is non-increasing.
  let prev = Infinity;
  for (const cls of [1, 2, 3, 4]) {
    const f = lgrFactor(cls);
    assert.ok(f > 0 && f <= prev, `class ${cls}: factor ${f} rose above the drier class (${prev})`);
    prev = f;
  }
});

test("IICRC S500: evaporation load factors match the standard and rise with class", () => {
  let prev = 0;
  for (const cls of [1, 2, 3, 4]) {
    assert.equal(evapFactor(cls), EVAP_LOAD[cls], `class ${cls} evaporation load`);
    assert.ok(evapFactor(cls) > prev, `class ${cls}: evaporation load did not rise with the wetter class`);
    prev = evapFactor(cls);
  }
});
