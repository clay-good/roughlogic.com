// Powder-coating coverage and reclaim savings: value-pin (calc-shop.js).
//
// computePowderCoatingCoverage is the standard powder-coating coverage relation:
//   theoretical coverage = 192.3 / (SG x mils)   (192.3 ft^2/lb at 1 mil, SG 1.0)
//   sprayed-to-waste coverage = theoretical x transfer efficiency
//   reclaim utilisation = TE + (1 - TE) x reclaim efficiency
//   powder (lb) = area / effective coverage
// Only the generic sweeps drove it. The 192.3 constant and the reclaim-utilisation formula
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePowderCoatingCoverage } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("SG 1.5 at 2.0 mils -> 64.1 ft^2/lb; 500 ft^2 job = 13.0 lb to waste at 60% TE", () => {
  const r = computePowderCoatingCoverage({ specific_gravity: 1.5, film_thickness_mils: 2, part_area_sqft: 500, transfer_efficiency: 0.6, reclaim_efficiency: 0.95, price_per_lb: 6 });
  assert.ok(near(r.theoretical_coverage_sqft_lb, 192.3 / (1.5 * 2)), "192.3 / (SG x mils)");
  assert.ok(near(r.theoretical_coverage_sqft_lb, 64.1));
  assert.ok(near(r.waste_coverage, 64.1 * 0.6), "effective = theoretical x transfer efficiency");
  assert.ok(near(r.waste_powder_lb, 500 / (64.1 * 0.6)), "lb = area / effective coverage");
  assert.ok(near(r.waste_powder_lb, 13.000520020800831));
  assert.ok(near(r.waste_cost, r.waste_powder_lb * 6), "cost = lb x price");
});

test("Reclaim utilisation = TE + (1 - TE) x reclaim efficiency", () => {
  const r = computePowderCoatingCoverage({ specific_gravity: 1.5, film_thickness_mils: 2, part_area_sqft: 500, transfer_efficiency: 0.6, reclaim_efficiency: 0.95 });
  assert.ok(near(r.utilization, 0.6 + (1 - 0.6) * 0.95), "0.6 + 0.4 x 0.95 = 0.98");
  assert.ok(near(r.utilization, 0.98));
  assert.ok(near(r.reclaim_powder_lb, 500 / (64.1 * 0.98)), "reclaim lb = area / (theoretical x utilisation)");
  assert.ok(near(r.reclaim_powder_lb, 7.959502053551529));
  assert.ok(near(r.saving_pct, (1 - r.reclaim_powder_lb / r.waste_powder_lb) * 100), "saving vs waste");
});

test("Theoretical coverage is inverse in both SG and film thickness", () => {
  const base = computePowderCoatingCoverage({ specific_gravity: 1.5, film_thickness_mils: 2, part_area_sqft: 500, transfer_efficiency: 0.6 });
  const thick = computePowderCoatingCoverage({ specific_gravity: 1.5, film_thickness_mils: 3, part_area_sqft: 500, transfer_efficiency: 0.6 });
  assert.ok(near(thick.theoretical_coverage_sqft_lb, base.theoretical_coverage_sqft_lb * 2 / 3), "3 mils vs 2 -> 2/3 the coverage");
  assert.ok(thick.waste_powder_lb > base.waste_powder_lb, "thicker film -> more powder");
  const dense = computePowderCoatingCoverage({ specific_gravity: 3.0, film_thickness_mils: 2, part_area_sqft: 500, transfer_efficiency: 0.6 });
  assert.ok(near(dense.theoretical_coverage_sqft_lb, base.theoretical_coverage_sqft_lb / 2), "2x SG -> half the coverage");
});

test("Zero reclaim is spray-to-waste: utilisation equals the transfer efficiency", () => {
  const r = computePowderCoatingCoverage({ specific_gravity: 1.5, film_thickness_mils: 2, part_area_sqft: 500, transfer_efficiency: 0.6, reclaim_efficiency: 0 });
  assert.ok(near(r.utilization, 0.6), "no reclaim -> utilisation = TE");
  assert.ok(near(r.reclaim_powder_lb, r.waste_powder_lb), "and the reclaim figure equals the waste figure");
});

test("Guards: non-positive SG/thickness/area and out-of-range efficiencies are refused", () => {
  assert.ok(computePowderCoatingCoverage({ specific_gravity: 0, film_thickness_mils: 2, part_area_sqft: 500, transfer_efficiency: 0.6 }).error, "zero SG refused");
  assert.ok(computePowderCoatingCoverage({ specific_gravity: 1.5, film_thickness_mils: 0, part_area_sqft: 500, transfer_efficiency: 0.6 }).error, "zero thickness refused");
  assert.ok(computePowderCoatingCoverage({ specific_gravity: 1.5, film_thickness_mils: 2, part_area_sqft: 500, transfer_efficiency: 0 }).error, "zero transfer refused");
  assert.ok(computePowderCoatingCoverage({ specific_gravity: 1.5, film_thickness_mils: 2, part_area_sqft: 500, transfer_efficiency: 0.6, reclaim_efficiency: 1.5 }).error, "reclaim > 1 refused");
});
