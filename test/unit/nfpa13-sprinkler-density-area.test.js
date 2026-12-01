// NFPA 13 density/area sprinkler minimums: value hold (calc-fire.js).
//
// SPRINKLER_HAZARD_MIN_DENSITY and SPRINKLER_HAZARD_MIN_AREA_FT2 hold the minimum
// design density (gpm/ft^2) and the baseline design area (ft^2) for each NFPA 13
// occupancy hazard classification, used to check a sprinkler design against the
// density/area method. The mutation screen (docs/table-mutation-screen.md) found
// 4 of 5 values in each table held by no test. An under-stated density is a
// life-safety defect, so every value is pinned.
//
// The expected figures are authored from NFPA 13 (density/area method), not
// copied from the code. The minimum densities are the published design minimums:
// Light 0.10, Ordinary Hazard Group 1 0.15, Ordinary Hazard Group 2 0.20, Extra
// Hazard Group 1 0.30, Extra Hazard Group 2 0.40 gpm/ft^2. The baseline design
// areas are 1500 ft^2 (light and ordinary) and 2500 ft^2 (extra). Free read-only
// at nfpa.org/freeaccess.

import { test } from "node:test";
import assert from "node:assert/strict";

import { SPRINKLER_HAZARD_MIN_DENSITY, SPRINKLER_HAZARD_MIN_AREA_FT2 } from "../../calc-fire.js";

// Hazard classes in increasing-severity order, with their NFPA 13 figures.
const NFPA13 = [
  { key: "light", density: 0.1, area: 1500 },
  { key: "ordinary_1", density: 0.15, area: 1500 },
  { key: "ordinary_2", density: 0.2, area: 1500 },
  { key: "extra_1", density: 0.3, area: 2500 },
  { key: "extra_2", density: 0.4, area: 2500 },
];

test("NFPA 13: minimum design density matches the standard for every hazard class", () => {
  for (const { key, density } of NFPA13) {
    assert.equal(SPRINKLER_HAZARD_MIN_DENSITY[key], density, `${key} density`);
  }
  // No stray classes drifted in or out.
  assert.deepEqual(Object.keys(SPRINKLER_HAZARD_MIN_DENSITY).sort(), NFPA13.map((h) => h.key).sort());
});

test("NFPA 13: baseline design area matches the standard for every hazard class", () => {
  for (const { key, area } of NFPA13) {
    assert.equal(SPRINKLER_HAZARD_MIN_AREA_FT2[key], area, `${key} area`);
  }
  assert.deepEqual(Object.keys(SPRINKLER_HAZARD_MIN_AREA_FT2).sort(), NFPA13.map((h) => h.key).sort());
});

test("NFPA 13: density strictly increases and area is non-decreasing with hazard severity", () => {
  let prevD = 0, prevA = 0;
  for (const { key } of NFPA13) {
    const d = SPRINKLER_HAZARD_MIN_DENSITY[key];
    const a = SPRINKLER_HAZARD_MIN_AREA_FT2[key];
    assert.ok(d > prevD, `${key}: density ${d} did not rise above the lighter class (${prevD})`);
    assert.ok(a >= prevA, `${key}: area ${a} fell below the lighter class (${prevA})`);
    prevD = d;
    prevA = a;
  }
});
