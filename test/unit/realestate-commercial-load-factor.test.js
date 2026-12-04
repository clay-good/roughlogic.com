// BOMA rentable/usable load factor (ANSI/BOMA Z65.1): value-pin (calc-realestate.js).
//
// computeCommercialLoadFactor: rentable = usable(1 + CAF); load factor = rentable/usable; annual rent =
//   rent x rentable; cost per usable = rent x load factor. Only the generic sweeps drove it. Values
//   authored from the BOMA relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCommercialLoadFactor as compute } from "../../calc-realestate.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 usable SF, 15% common-area factor, $30/rentable SF", () => {
  const r = compute({ usable_sf: 10000, common_area_factor: 0.15, base_rent: 30 });
  assert.ok(near(r.rentable_sf, 10000 * 1.15), "11,500 rentable SF");
  assert.ok(near(r.load_factor, 1.15), "load factor 1.15");
  assert.ok(near(r.annual_rent, 30 * 11500), "$345k/yr");
  assert.ok(near(r.cost_per_usable, 30 * 1.15), "$34.50 per usable SF");
});

test("Guards: factor >= 1, non-positive usable", () => {
  assert.ok(compute({ usable_sf: 10000, common_area_factor: 15, base_rent: 30 }).error, "fraction not percent");
  assert.ok(compute({ usable_sf: 0, common_area_factor: 0.15, base_rent: 30 }).error, "usable positive");
});
