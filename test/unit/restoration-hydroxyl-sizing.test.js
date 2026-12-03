// Hydroxyl generator sizing (ANSI/IICRC S700): value-pin (calc-restoration.js).
//
// computeHydroxylSizing: units = ceil(structure_volume / unit_coverage); expected_days echoes
//   the entry (null when non-positive). Hydroxyl is occupied-safe but slow.
// Only the generic sweeps drove it. The volume/coverage ceiling is authored here, not read from
// the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydroxylSizing } from "../../calc-restoration.js";

test("12,000 ft^3 at 6,000 ft^3/unit -> 2 generators, 3 days", () => {
  const r = computeHydroxylSizing({ structure_volume_ft3: 12000, unit_coverage_ft3: 6000, expected_days: 3 });
  assert.equal(r.units, 2, "ceil(12000 / 6000) = 2");
  assert.equal(r.expected_days, 3);
});

test("A partial unit rounds up; an exact multiple does not", () => {
  const partial = computeHydroxylSizing({ structure_volume_ft3: 12001, unit_coverage_ft3: 6000, expected_days: 3 });
  const exact = computeHydroxylSizing({ structure_volume_ft3: 18000, unit_coverage_ft3: 6000, expected_days: 3 });
  assert.equal(partial.units, 3, "ceil(12001 / 6000) = 3");
  assert.equal(exact.units, 3, "ceil(18000 / 6000) = 3, not 4");
});

test("A non-positive run time reports null days", () => {
  const r = computeHydroxylSizing({ structure_volume_ft3: 12000, unit_coverage_ft3: 6000, expected_days: 0 });
  assert.equal(r.expected_days, null);
  assert.equal(r.units, 2, "unit count is unaffected");
});

test("Guards: non-positive volume or coverage", () => {
  assert.ok(computeHydroxylSizing({ structure_volume_ft3: 0, unit_coverage_ft3: 6000 }).error, "zero volume refused");
  assert.ok(computeHydroxylSizing({ structure_volume_ft3: 12000, unit_coverage_ft3: 0 }).error, "zero coverage refused");
});
