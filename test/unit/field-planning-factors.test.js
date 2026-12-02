// Backcountry/field planning factors: bound + monotonic hold (calc-field.js).
//
// TERRAIN_FACTORS (pace multiplier by terrain), WATER_LITERS_BASELINE (daily
// water by ambient band), and EXERTION_KCAL_FACTOR (metabolic multiplier by
// exertion) are planning-estimate tables. The mutation screen
// (docs/table-mutation-screen.md) found 4/5, 3/4, and 3/4 of them held by no
// test. These are convention figures rather than a single crisp standard, so the
// exact values are NOT value-pinned; this test holds the structure they must have
// -- the flat-terrain 1.0 baseline, the ordering, and plausible bounds -- which
// catches a swapped or grossly wrong factor. All three tables are exported.

import { test } from "node:test";
import assert from "node:assert/strict";

import { TERRAIN_FACTORS, WATER_LITERS_BASELINE, EXERTION_KCAL_FACTOR } from "../../calc-field.js";

const strictlyIncreasing = (values, label) => {
  let prev = -Infinity;
  for (const v of values) {
    assert.ok(v > prev, `${label}: ${v} not greater than the previous (${prev})`);
    prev = v;
  }
};

test("terrain factors: flat is the 1.0 baseline and harder terrain is slower", () => {
  assert.equal(TERRAIN_FACTORS.flat, 1.0, "flat terrain is the 1.0 baseline");
  strictlyIncreasing(
    [TERRAIN_FACTORS.flat, TERRAIN_FACTORS.rolling, TERRAIN_FACTORS.steep, TERRAIN_FACTORS.brush, TERRAIN_FACTORS.snow],
    "terrain factor",
  );
  for (const [k, v] of Object.entries(TERRAIN_FACTORS)) {
    assert.ok(v >= 1.0 && v <= 2.0, `${k}: factor ${v} outside 1.0-2.0`);
  }
});

test("water baseline rises with the ambient band, in a plausible daily range", () => {
  strictlyIncreasing(
    [WATER_LITERS_BASELINE.cool, WATER_LITERS_BASELINE.moderate, WATER_LITERS_BASELINE.hot, WATER_LITERS_BASELINE.extreme],
    "water liters",
  );
  for (const [k, v] of Object.entries(WATER_LITERS_BASELINE)) {
    assert.ok(v > 0 && v <= 10, `${k}: ${v} L/day outside 0-10`);
  }
});

test("exertion factor rises with effort and always exceeds the basal 1.0", () => {
  strictlyIncreasing(
    [EXERTION_KCAL_FACTOR.easy, EXERTION_KCAL_FACTOR.moderate, EXERTION_KCAL_FACTOR.hard, EXERTION_KCAL_FACTOR.extreme],
    "exertion factor",
  );
  for (const [k, v] of Object.entries(EXERTION_KCAL_FACTOR)) {
    assert.ok(v > 1.0 && v <= 3.0, `${k}: factor ${v} outside (1.0, 3.0]`);
  }
});
