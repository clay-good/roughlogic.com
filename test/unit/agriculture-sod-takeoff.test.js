// Sod takeoff (order area, slabs, pallets): value-pin (calc-agriculture.js).
//
// computeSodTakeoff: ordered area = lawn area x (1 + waste/100), in square yards (/9); slabs =
//   ceil(order / slab coverage); pallets = ceil(order / pallet coverage) (defaults ~10 and ~450 ft^2).
//   Only the generic sweeps drove it. The takeoff is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSodTakeoff as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2500 ft^2 lawn, 5% waste, 10 ft^2 slab, 450 ft^2 pallet -> 2625 ft^2, 263 slabs, 6 pallets", () => {
  const r = compute({ lawn_ft2: 2500, waste_pct: 5, slab_ft2: 10, pallet_ft2: 450 });
  assert.ok(near(r.order_ft2, 2500 * (1 + 5 / 100)), "lawn x (1 + waste/100) = 2625");
  assert.ok(near(r.order_syd, 2625 / 9), "291.67 syd");
  assert.equal(r.slabs, Math.ceil(2625 / 10 - 1e-9), "ceil(order / slab) = 263");
  assert.equal(r.pallets, Math.ceil(2625 / 450 - 1e-9), "ceil(order / pallet) = 6");
});

test("Zero waste orders exactly the lawn area; piece counts round up", () => {
  const r = compute({ lawn_ft2: 2500, waste_pct: 0, slab_ft2: 10, pallet_ft2: 450 });
  assert.ok(near(r.order_ft2, 2500), "no waste -> 2500 ft^2");
  assert.equal(r.slabs, 250, "2500 / 10 = 250 slabs exactly");
  assert.equal(r.pallets, Math.ceil(2500 / 450 - 1e-9), "ceil(5.56) = 6 pallets");
});

test("Guards: non-positive lawn, negative waste, non-positive coverage", () => {
  assert.ok(compute({ lawn_ft2: 0, waste_pct: 5 }).error, "zero lawn refused");
  assert.ok(compute({ lawn_ft2: 2500, waste_pct: -5 }).error, "negative waste refused");
  assert.ok(compute({ lawn_ft2: 2500, waste_pct: 5, slab_ft2: 0 }).error, "zero slab coverage refused");
  assert.ok(compute({ lawn_ft2: 2500, waste_pct: 5, pallet_ft2: 0 }).error, "zero pallet coverage refused");
});
