// Bulk mulch / topsoil volume take-off: value-pin (calc-farmproduction.js).
//
// computeMulchTopsoilVolume: yd^3 = area x (depth/12) / 27 x (1 + waste/100); bags = ceil(yd^3 x 27 /
//   bag ft^3); tons = yd^3 x bulk density (null if blank); loads = ceil(yd^3 / load). Only the generic
//   sweeps drove it. The volume math is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMulchTopsoilVolume as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 ft2 at 3 in, 1.1 ton/yd3, 2 ft3 bags, 10 yd3 loads -> 9.26 yd3, 125 bags, 10.19 tons, 1 load", () => {
  const r = compute({ area_ft2: 1000, depth_in: 3, bulk_density: 1.1, bag_ft3: 2, load_yd3: 10, waste_pct: 0 });
  assert.ok(near(r.yd3, 1000 * (3 / 12) / 27), "area x depth/12 / 27 = 9.259 yd3");
  assert.equal(r.bags, Math.ceil(r.yd3 * 27 / 2 - 1e-9), "ceil(yd3 x 27 / bag) = 125");
  assert.ok(near(r.tons, r.yd3 * 1.1), "yd3 x density = 10.19 tons");
  assert.equal(r.loads, 1, "ceil(9.26 / 10) = 1 load");
});

test("Blank density returns null tons; waste scales the volume", () => {
  const noDens = compute({ area_ft2: 1000, depth_in: 3 });
  assert.equal(noDens.tons, null, "no density -> tons null");
  const waste = compute({ area_ft2: 1000, depth_in: 3, bulk_density: 1.1, waste_pct: 10 });
  assert.ok(near(waste.yd3, (1000 * 0.25 / 27) * 1.10), "10% waste adds 10%");
});

test("Guards: non-positive area/depth, negative waste, non-positive density when given", () => {
  assert.ok(compute({ area_ft2: 0, depth_in: 3 }).error, "zero area refused");
  assert.ok(compute({ area_ft2: 1000, depth_in: 0 }).error, "zero depth refused");
  assert.ok(compute({ area_ft2: 1000, depth_in: 3, waste_pct: -5 }).error, "negative waste refused");
  assert.ok(compute({ area_ft2: 1000, depth_in: 3, bulk_density: -1 }).error, "negative density refused");
});
