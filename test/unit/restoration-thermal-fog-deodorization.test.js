// Thermal-fog deodorant quantity (ANSI/IICRC S700): value-pin (calc-restoration.js).
//
// computeThermalFogDeodorization: deodorant_oz = (volume/1000) x dose_oz_per_1000ft3 x passes;
//   deodorant_gal = oz / 128 (128 fl oz per US gallon).
// Only the generic sweeps drove it. The per-1000-ft^3 dose and the /128 gallon conversion are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThermalFogDeodorization } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8000 ft^3, 5 oz/1000 ft^3, 1 pass -> 40 oz (0.3125 gal)", () => {
  const r = computeThermalFogDeodorization({ structure_volume_ft3: 8000, dose_oz_per_1000ft3: 5, treatments: 1 });
  assert.ok(near(r.deodorant_oz, (8000 / 1000) * 5 * 1), "oz = (vol/1000) x dose x passes");
  assert.equal(r.deodorant_oz, 40);
  assert.ok(near(r.deodorant_gal, 40 / 128), "gal = oz / 128");
  assert.equal(r.deodorant_gal, 0.3125);
});

test("Quantity scales with volume, dose, and pass count", () => {
  const base = computeThermalFogDeodorization({ structure_volume_ft3: 8000, dose_oz_per_1000ft3: 5, treatments: 1 });
  const twoPass = computeThermalFogDeodorization({ structure_volume_ft3: 8000, dose_oz_per_1000ft3: 5, treatments: 2 });
  const bigger = computeThermalFogDeodorization({ structure_volume_ft3: 16000, dose_oz_per_1000ft3: 5, treatments: 1 });
  assert.ok(near(twoPass.deodorant_oz, base.deodorant_oz * 2), "two passes, twice the deodorant");
  assert.ok(near(bigger.deodorant_oz, base.deodorant_oz * 2), "twice the volume, twice the deodorant");
});

test("Guards: non-positive volume or dose, and a pass count below 1", () => {
  assert.ok(computeThermalFogDeodorization({ structure_volume_ft3: 0, dose_oz_per_1000ft3: 5, treatments: 1 }).error, "zero volume refused");
  assert.ok(computeThermalFogDeodorization({ structure_volume_ft3: 8000, dose_oz_per_1000ft3: 0, treatments: 1 }).error, "zero dose refused");
  assert.ok(computeThermalFogDeodorization({ structure_volume_ft3: 8000, dose_oz_per_1000ft3: 5, treatments: 0 }).error, "zero passes refused");
});
