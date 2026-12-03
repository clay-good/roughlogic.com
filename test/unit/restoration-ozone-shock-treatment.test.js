// Ozone shock deodorization sizing (ANSI/IICRC S700): value-pin (calc-restoration.js).
//
// computeOzoneShockTreatment: generators = ceil(structure_volume / rated_volume_per_unit);
//   the treatment time echoes the entry, aeration defaults to 120 min, and lockout is always
//   required (ozone is a respiratory toxin; reenter below the 0.1 ppm OSHA limit).
// Only the generic sweeps drove it. The volume/rated ceiling and the always-on lockout are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOzoneShockTreatment } from "../../calc-restoration.js";

test("8000 ft^3 at 2000 ft^3/unit -> 4 generators, lockout required", () => {
  const r = computeOzoneShockTreatment({ structure_volume_ft3: 8000, rated_volume_per_unit: 2000, treatment_time_hr: 24, aeration_min: 120 });
  assert.equal(r.generators_needed, 4, "ceil(8000 / 2000) = 4");
  assert.equal(r.treatment_time_hr, 24, "treatment time echoes the entry");
  assert.equal(r.aeration_min, 120);
  assert.equal(r.lockout_required, true, "ozone treatment is never run occupied");
});

test("A partial unit rounds UP (you cannot under-size the generator count)", () => {
  const r = computeOzoneShockTreatment({ structure_volume_ft3: 8001, rated_volume_per_unit: 2000, treatment_time_hr: 24 });
  assert.equal(r.generators_needed, 5, "ceil(8001 / 2000) = 5");
});

test("An exact multiple does not round up", () => {
  const r = computeOzoneShockTreatment({ structure_volume_ft3: 6000, rated_volume_per_unit: 2000, treatment_time_hr: 24 });
  assert.equal(r.generators_needed, 3, "ceil(6000 / 2000) = 3, not 4");
});

test("A blank aeration time falls back to the 120 min default", () => {
  const r = computeOzoneShockTreatment({ structure_volume_ft3: 8000, rated_volume_per_unit: 2000, treatment_time_hr: 24, aeration_min: 0 });
  assert.equal(r.aeration_min, 120, "non-positive aeration -> 120 min default");
});

test("Guards: non-positive volume, rated volume, or treatment time", () => {
  assert.ok(computeOzoneShockTreatment({ structure_volume_ft3: 0, rated_volume_per_unit: 2000, treatment_time_hr: 24 }).error, "zero volume refused");
  assert.ok(computeOzoneShockTreatment({ structure_volume_ft3: 8000, rated_volume_per_unit: 0, treatment_time_hr: 24 }).error, "zero rated volume refused");
  assert.ok(computeOzoneShockTreatment({ structure_volume_ft3: 8000, rated_volume_per_unit: 2000, treatment_time_hr: 0 }).error, "zero treatment time refused");
});
