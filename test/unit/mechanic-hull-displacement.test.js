// Hull displacement by Archimedes and block coefficient: value-pin (calc-mechanic.js).
//
// computeHullDisplacement is the first-order block estimate:
//   volume = LWL x BWL x draft x Cb ; weight = volume x water density
//   long tons = weight / 2240 ; seawater 64.0 pcf, fresh 62.4
// Only the generic sweeps drove it. The L x B x T x Cb volume and the 2240 lb/long-ton are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHullDisplacement } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30 x 10 x 4, Cb 0.5, seawater -> 600 ft^3, 38,400 lb, 17.14 long tons", () => {
  const r = computeHullDisplacement({ lwl_ft: 30, bwl_ft: 10, draft_ft: 4, block_coefficient: 0.5, water_density_pcf: 64 });
  assert.ok(near(r.displacement_ft3, 30 * 10 * 4 * 0.5), "vol = LWL x BWL x draft x Cb");
  assert.equal(r.displacement_ft3, 600);
  assert.ok(near(r.displacement_lb, 600 * 64), "weight = vol x density");
  assert.equal(r.displacement_lb, 38400);
  assert.ok(near(r.displacement_long_tons, 38400 / 2240), "long tons = weight / 2240");
  assert.ok(near(r.displacement_long_tons, 17.142857142857142));
});

test("Fresh water (62.4 pcf) displaces less weight for the same immersed volume", () => {
  const sea = computeHullDisplacement({ lwl_ft: 30, bwl_ft: 10, draft_ft: 4, block_coefficient: 0.5, water_density_pcf: 64 });
  const fresh = computeHullDisplacement({ lwl_ft: 30, bwl_ft: 10, draft_ft: 4, block_coefficient: 0.5, water_density_pcf: 62.4 });
  assert.ok(near(fresh.displacement_lb / sea.displacement_lb, 62.4 / 64), "weight scales with density");
});

test("Displacement is linear in the block coefficient", () => {
  const fine = computeHullDisplacement({ lwl_ft: 30, bwl_ft: 10, draft_ft: 4, block_coefficient: 0.4 });
  const full = computeHullDisplacement({ lwl_ft: 30, bwl_ft: 10, draft_ft: 4, block_coefficient: 0.6 });
  assert.ok(near(full.displacement_ft3 / fine.displacement_ft3, 0.6 / 0.4), "Cb scales the fill fraction directly");
});

test("Guards: non-positive dimensions, Cb out of (0,1], and non-positive density", () => {
  assert.ok(computeHullDisplacement({ lwl_ft: 0, bwl_ft: 10, draft_ft: 4, block_coefficient: 0.5 }).error, "zero LWL refused");
  assert.ok(computeHullDisplacement({ lwl_ft: 30, bwl_ft: 10, draft_ft: 4, block_coefficient: 1.5 }).error, "Cb > 1 refused");
  assert.ok(computeHullDisplacement({ lwl_ft: 30, bwl_ft: 10, draft_ft: 4, block_coefficient: 0.5, water_density_pcf: 0 }).error, "zero density refused");
});
