// Floor area ratio (zoning intensity): value-pin (calc-realestate.js).
//
// computeFloorAreaRatio: FAR = building floor area / lot area; max buildable = FAR_limit x lot;
//   remaining = max - built. Only the generic sweeps drove it. Values authored from the zoning definition,
//   not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFloorAreaRatio as compute } from "../../calc-realestate.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30,000 SF building on a 20,000 SF lot, FAR limit 2.0", () => {
  const r = compute({ building_floor_area_sf: 30000, lot_area_sf: 20000, far_limit: 2.0 });
  assert.ok(near(r.far, 30000 / 20000), "FAR 1.5");
  assert.ok(near(r.max_buildable_sf, 2.0 * 20000), "40,000 SF max buildable");
  assert.ok(near(r.remaining_sf, 40000 - 30000), "10,000 SF left");
  assert.equal(r.within, true, "within the 2.0 limit");
});

test("Guards: non-positive lot, negative limit", () => {
  assert.ok(compute({ building_floor_area_sf: 30000, lot_area_sf: 0, far_limit: 2 }).error, "lot positive");
  assert.ok(compute({ building_floor_area_sf: 30000, lot_area_sf: 20000, far_limit: -1 }).error, "limit non-negative");
});
