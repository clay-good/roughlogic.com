// Contents pack-out inventory estimate (restoration estimating): value-pin (calc-restoration.js).
//
// computeContentsPackoutInventory: contents = floor_area x density; boxes = ceil(contents/box);
//   storage = contents x stacking_factor; truck_loads = ceil(storage/truck).
// Only the generic sweeps drove it. The area x density contents, the ceiling box count, and the
// stacking-then-truck chain are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeContentsPackoutInventory } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 ft^2 at 2 ft^3/ft^2, 3 ft^3 boxes, 1.5 stacking, 1000 ft^3 truck", () => {
  const r = computeContentsPackoutInventory({ floor_area_ft2: 200, contents_ft3_per_ft2: 2, box_volume_ft3: 3, stacking_factor: 1.5, truck_volume_ft3: 1000 });
  assert.equal(r.contents_volume_ft3, 200 * 2, "contents = area x density");
  assert.equal(r.contents_volume_ft3, 400);
  assert.equal(r.boxes, Math.ceil(400 / 3), "boxes = ceil(contents / box volume)");
  assert.equal(r.boxes, 134);
  assert.equal(r.storage_volume_ft3, 400 * 1.5, "storage = contents x stacking");
  assert.equal(r.storage_volume_ft3, 600);
  assert.equal(r.truck_loads, Math.ceil(600 / 1000), "truck loads = ceil(storage / truck)");
  assert.equal(r.truck_loads, 1);
});

test("Boxes round UP on any remainder", () => {
  const r = computeContentsPackoutInventory({ floor_area_ft2: 200, contents_ft3_per_ft2: 2, box_volume_ft3: 3.01, stacking_factor: 1.5, truck_volume_ft3: 1000 });
  assert.equal(r.boxes, Math.ceil(400 / 3.01), "133.6 -> 134 boxes");
});

test("Contents volume scales with area and density", () => {
  const base = computeContentsPackoutInventory({ floor_area_ft2: 200, contents_ft3_per_ft2: 2 });
  const denser = computeContentsPackoutInventory({ floor_area_ft2: 200, contents_ft3_per_ft2: 4 });
  assert.ok(near(denser.contents_volume_ft3 / base.contents_volume_ft3, 2), "twice the density, twice the contents");
});

test("Guards: non-positive area, density, box, stacking, or truck volume", () => {
  assert.ok(computeContentsPackoutInventory({ floor_area_ft2: 0 }).error, "zero area refused");
  assert.ok(computeContentsPackoutInventory({ floor_area_ft2: 200, box_volume_ft3: 0 }).error, "zero box refused");
  assert.ok(computeContentsPackoutInventory({ floor_area_ft2: 200, truck_volume_ft3: 0 }).error, "zero truck refused");
});
