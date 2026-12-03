// Grain-bin wall (eave) height for a target capacity: value-pin (calc-agriculture.js).
//
// computeGrainBinHeightForCapacity: the inverse of bin capacity, from bushels = (floor_area x eave +
//   roof_cone) x packing x 0.8036 solve eave = (target_ft3/packing - cone_ft3) / floor_area, with
//   1 ft^3 = 0.8036 bushels and floor_area = pi (d/2)^2. Only the generic sweeps drove it. The bin
//   geometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGrainBinHeightForCapacity as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12875 bu, 30 ft dia, 8 ft peak cone, no packing -> ~20 ft eave", () => {
  const r = compute({ target_bushels: 12875, diameter_ft: 30, peak_height_ft: 8, packing_factor: 1.0 });
  const area = Math.PI * 15 * 15;
  const cone = (1 / 3) * area * 8;
  const target_ft3 = 12875 / 0.8036;
  assert.ok(near(r.area_ft2, area), "floor area = pi (d/2)^2");
  assert.ok(near(r.eave_height_ft, (target_ft3 / 1.0 - cone) / area), "(target_ft3/pack - cone)/area");
  assert.ok(near(r.eave_height_ft, 19.99934, 1e-4), "~20 ft wall");
});

test("A flat fill (no cone) needs more wall; packing lowers it", () => {
  const flat = compute({ target_bushels: 12875, diameter_ft: 30, peak_height_ft: 0, packing_factor: 1.0 });
  const area = Math.PI * 225;
  assert.ok(near(flat.eave_height_ft, (12875 / 0.8036) / area), "flat: target_ft3 / area");
  const packed = compute({ target_bushels: 12875, diameter_ft: 30, peak_height_ft: 0, packing_factor: 1.05 });
  assert.ok(packed.eave_height_ft < flat.eave_height_ft, "packing fits the grain in less wall");
});

test("Guards: cone alone meets the target, non-positive target/diameter, zero packing", () => {
  assert.ok(compute({ target_bushels: 100, diameter_ft: 30, peak_height_ft: 40 }).error, "roof cone already meets the target");
  assert.ok(compute({ target_bushels: 0, diameter_ft: 30 }).error, "zero target refused");
  assert.ok(compute({ target_bushels: 12875, diameter_ft: 0 }).error, "zero diameter refused");
  assert.ok(compute({ target_bushels: 12875, diameter_ft: 30, packing_factor: 0 }).error, "zero packing refused");
});
