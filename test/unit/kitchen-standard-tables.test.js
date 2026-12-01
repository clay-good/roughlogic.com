// Kitchen standard tables: keg volumes and sanitizer concentrations.
//
// KEG_SIZES_GAL (US beer barrel fractions) and SANITIZER_BANDS (FDA Food Code
// sanitizer concentration ranges) back the keg-yield and sanitizer tools. A
// mutation screen (docs/table-mutation-screen.md) found most of their values
// held by no test.
//
// Values authored here from the standard US beer-barrel definition (1 bbl = 31
// gal) and the FDA Food Code (4-501.114), not copied from the code. The quat
// band (150-400 ppm) is EPA-label/manufacturer driven rather than a fixed Food
// Code number, so it is not asserted against a standard here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeKegYield, computeKitchenSanitizerPpm } from "../../calc-kitchen.js";

// US beer keg volumes (1 barrel = 31 US gal).
const KEGS = { half_barrel: 15.5, quarter_barrel: 7.75, sixth_barrel: 5.16, full_barrel: 31.0 };

test("US beer barrel: computeKegYield pins every keg volume", () => {
  for (const [keg_size, gal] of Object.entries(KEGS)) {
    const r = computeKegYield({ keg_size, serving_oz: 16, loss_fraction: 0.15, keg_cost: 100, menu_price: 5 });
    assert.ok(!r.error, `${keg_size}: ${r.error || "ok"}`);
    assert.equal(r.gallons, gal, `${keg_size} gal`);
  }
});

// FDA Food Code 4-501.114 sanitizer concentration ranges (ppm).
const SANITIZERS = { chlorine: [50, 100], iodine: [12.5, 25] };

test("FDA Food Code: computeKitchenSanitizerPpm pins the chlorine and iodine bands", () => {
  for (const [sanitizer_type, [lo, hi]] of Object.entries(SANITIZERS)) {
    const r = computeKitchenSanitizerPpm({ sanitizer_type, active_pct: 8, target_ppm: lo, batch_gallons: 1 });
    assert.ok(!r.error, `${sanitizer_type}: ${r.error || "ok"}`);
    assert.equal(r.band_lo, lo, `${sanitizer_type} low`);
    assert.equal(r.band_hi, hi, `${sanitizer_type} high`);
  }
});
