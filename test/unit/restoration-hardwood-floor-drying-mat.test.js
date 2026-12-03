// Hardwood floor drying-mat count (IICRC S500 Class 4): value-pin (calc-restoration.js).
//
// computeHardwoodFloorDryingMat: mats = ceil(floor_area / mat_coverage);
//   suction_units = ceil(mats / mats_per_unit).
// Only the generic sweeps drove it. The two ceiling counts are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHardwoodFloorDryingMat } from "../../calc-restoration.js";

test("240 ft^2 at 6 ft^2/mat, 16 mats/unit -> 40 mats, 3 suction units", () => {
  const r = computeHardwoodFloorDryingMat({ floor_area_ft2: 240, mat_coverage_ft2: 6, mats_per_unit: 16 });
  assert.equal(r.mats_needed, Math.ceil(240 / 6), "mats = ceil(area / coverage)");
  assert.equal(r.mats_needed, 40);
  assert.equal(r.suction_units, Math.ceil(40 / 16), "units = ceil(mats / mats-per-unit)");
  assert.equal(r.suction_units, 3);
});

test("A partial mat and a partial unit both round up", () => {
  const r = computeHardwoodFloorDryingMat({ floor_area_ft2: 241, mat_coverage_ft2: 6, mats_per_unit: 16 });
  assert.equal(r.mats_needed, Math.ceil(241 / 6), "40.17 -> 41 mats");
  assert.equal(r.mats_needed, 41);
  assert.equal(r.suction_units, Math.ceil(41 / 16), "41/16 -> 3 units");
});

test("Smaller per-mat coverage needs more mats", () => {
  const big = computeHardwoodFloorDryingMat({ floor_area_ft2: 240, mat_coverage_ft2: 6, mats_per_unit: 16 });
  const small = computeHardwoodFloorDryingMat({ floor_area_ft2: 240, mat_coverage_ft2: 3, mats_per_unit: 16 });
  assert.equal(small.mats_needed, big.mats_needed * 2, "half the coverage, twice the mats");
});

test("Guards: non-positive area, coverage, or mats-per-unit", () => {
  assert.ok(computeHardwoodFloorDryingMat({ floor_area_ft2: 0, mat_coverage_ft2: 6, mats_per_unit: 16 }).error, "zero area refused");
  assert.ok(computeHardwoodFloorDryingMat({ floor_area_ft2: 240, mat_coverage_ft2: 0, mats_per_unit: 16 }).error, "zero coverage refused");
  assert.ok(computeHardwoodFloorDryingMat({ floor_area_ft2: 240, mat_coverage_ft2: 6, mats_per_unit: 0 }).error, "zero mats-per-unit refused");
});
