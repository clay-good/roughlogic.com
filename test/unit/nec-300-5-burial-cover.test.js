// NEC Table 300.5 minimum burial cover (calc-electricalreferences.js).
//
// _BURIAL_COVER is the NEC Table 300.5 minimum cover (inches) by location and
// wiring method. A mutation screen (docs/table-mutation-screen.md) found 33 of
// its 35 values held by no test. An under-stated cover tells someone to bury a
// circuit too shallow -- a dig-strike / shock hazard.
//
// This test drives every (location, wiring method) cell through
// computeBurialDepth3005 and compares to cover values authored here from NEC
// Table 300.5 (0-1000 V), not copied from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBurialDepth3005 } from "../../calc-electricalreferences.js";

// Column order: direct burial, RMC/IMC, PVC raceway, residential 120V/20A GFCI,
// low-voltage <=30V.
const METHODS = [
  "direct burial cable/conductors",
  "RMC or IMC",
  "nonmetallic raceway (PVC etc.)",
  "residential 120V/20A GFCI branch",
  "low-voltage <=30V (irrigation/landscape)",
];

// NEC Table 300.5 rows: location -> [col1..col5], in inches.
const TABLE_300_5 = {
  "general earth": [24, 6, 18, 12, 6],
  "in trench below 2in concrete": [18, 6, 12, 6, 6],
  "under 4in exterior slab (no vehicles)": [18, 4, 4, 6, 6],
  "under streets/roads/driveways(public)": [24, 24, 24, 24, 24],
  "one/two-family driveway/parking": [18, 18, 18, 12, 18],
  "under a building": [0, 0, 0, 0, 0], // in raceway only
};

test("NEC Table 300.5: computeBurialDepth3005 pins every cover value", () => {
  for (const [location, covers] of Object.entries(TABLE_300_5)) {
    METHODS.forEach((wiring_method, i) => {
      const r = computeBurialDepth3005({ wiring_method, location });
      assert.ok(!r.error, `${location} / ${wiring_method}: ${r.error || "ok"}`);
      assert.equal(r.min_cover_in, covers[i], `${location} / ${wiring_method}`);
    });
  }
});
