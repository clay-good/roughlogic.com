// USDA grain test weights and standard moisture: value-pin + yield mechanics
// (calc-agriculture.js).
//
// TEST_WEIGHT_LB_PER_BU is the legal/USDA pounds per bushel for each crop, and
// STD_MOISTURE_PCT is the market standard moisture to which wet-harvest weight is
// shrunk. The mutation screen (docs/table-mutation-screen.md) found both held by
// no test. A wrong bushel weight or standard moisture mis-states paid yield, so
// each value is pinned to the published USDA grain standard -- authored from the
// standard, not read from the code.
//
// computeCropYield divides harvested pounds by the test weight and shrinks wet
// weight toward the standard moisture; the test drives it to expose both.

import { test } from "node:test";
import assert from "node:assert/strict";

import { TEST_WEIGHT_LB_PER_BU, STD_MOISTURE_PCT, computeCropYield } from "../../calc-agriculture.js";

// USDA / legal bushel weights (lb) and market standard moisture (%).
const WEIGHT = { corn: 56, soy: 60, wheat: 60 };
const MOISTURE = { corn: 15.5, soy: 13, wheat: 13.5 };

test("USDA: the bushel test weight matches the standard for every crop", () => {
  for (const [crop, lb] of Object.entries(WEIGHT)) {
    assert.equal(TEST_WEIGHT_LB_PER_BU[crop], lb, `${crop}: ${lb} lb/bu`);
  }
});

test("USDA: the standard market moisture matches the standard for every crop", () => {
  for (const [crop, pct] of Object.entries(MOISTURE)) {
    assert.equal(STD_MOISTURE_PCT[crop], pct, `${crop}: ${pct}% standard moisture`);
  }
});

test("USDA: one bushel-weight of grain over one acre at standard moisture is 1 bu/acre", () => {
  // 1 row x 12-in spacing (1 ft) x 43,560 ft -> a 1-acre strip. At the crop's
  // standard moisture there is no shrink, so (test-weight lb)/acre = 1 bu/acre.
  for (const crop of Object.keys(WEIGHT)) {
    const r = computeCropYield({
      crop, rows_per_pass: 1, row_spacing_in: 12, measured_length_ft: 43560,
      weight_in_strip_lb: WEIGHT[crop], current_moisture_pct: MOISTURE[crop],
    });
    assert.ok(!r.error, `${crop}: ${r.error || "ok"}`);
    assert.equal(r.std_moisture_pct, MOISTURE[crop], `${crop}: reports its standard moisture`);
    assert.ok(Math.abs(r.yield_bu_per_acre - 1) < 1e-9, `${crop}: ${r.yield_bu_per_acre} should be 1 bu/acre`);
  }
});

test("USDA: wet grain shrinks toward the standard moisture before the bushel conversion", () => {
  // Corn at 20% harvest moisture shrinks by (100-20)/(100-15.5). Over a 1-acre
  // strip of 84.5 lb -> 80 dry lb -> 80/56 bu/acre, which pins the 15.5% std.
  const r = computeCropYield({
    crop: "corn", rows_per_pass: 1, row_spacing_in: 12, measured_length_ft: 43560,
    weight_in_strip_lb: 84.5, current_moisture_pct: 20,
  });
  assert.ok(!r.error, r.error);
  const expected = (84.5 * (100 - 20) / (100 - 15.5)) / 56;
  assert.ok(Math.abs(r.yield_bu_per_acre - expected) < 1e-9, `${r.yield_bu_per_acre} vs ${expected}`);
  // Sanity: 84.5 lb at 20% -> 80 dry lb -> 80/56 bu.
  assert.ok(Math.abs(r.yield_bu_per_acre - 80 / 56) < 1e-9, "80 dry lb / 56 lb per bu");
});

test("USDA: an unknown crop is refused", () => {
  assert.ok(computeCropYield({ crop: "barley", rows_per_pass: 1, row_spacing_in: 12, measured_length_ft: 100, weight_in_strip_lb: 10, current_moisture_pct: 13 }).error);
});
