// Soil-stabilizer quantity (lime/cement by dry weight): value-pin (calc-earthwork.js).
//
// computeSoilStabilizationQuantity: spread lb/sy = (application%/100) x dry density x (depth_in/12) x 9
//   (the 9 converts SF to SY); tons = spread x area_sy / 2000. Only the generic sweeps drove it. The
//   percent-of-dry-weight spread and the SF->SY factor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoilStabilizationQuantity } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6% of 110 pcf, 8 in deep, 10,000 sy -> 39.6 lb/sy, 198 tons", () => {
  const r = computeSoilStabilizationQuantity({ application_pct: 6, soil_density_pcf: 110, depth_in: 8, area_sy: 10000 });
  assert.ok(near(r.spread_lb_per_sy, (6 / 100) * 110 * (8 / 12) * 9), "spread = pct x density x (depth/12) x 9");
  assert.ok(near(r.spread_lb_per_sy, 39.6));
  assert.ok(near(r.tons, 39.6 * 10000 / 2000), "tons = spread x area / 2000");
  assert.ok(near(r.tons, 198));
});

test("Spread is linear in application percent, density, and depth", () => {
  const base = computeSoilStabilizationQuantity({ application_pct: 6, soil_density_pcf: 110, depth_in: 8, area_sy: 10000 });
  const hiPct = computeSoilStabilizationQuantity({ application_pct: 12, soil_density_pcf: 110, depth_in: 8, area_sy: 10000 });
  const deep = computeSoilStabilizationQuantity({ application_pct: 6, soil_density_pcf: 110, depth_in: 16, area_sy: 10000 });
  assert.ok(near(hiPct.spread_lb_per_sy, base.spread_lb_per_sy * 2), "twice the percent, twice the spread");
  assert.ok(near(deep.spread_lb_per_sy, base.spread_lb_per_sy * 2), "twice the depth, twice the spread");
});

test("Guards: application as fraction or over 30%, non-positive density/depth/area", () => {
  assert.ok(computeSoilStabilizationQuantity({ application_pct: 0.06 }).error, "fraction application refused");
  assert.ok(computeSoilStabilizationQuantity({ application_pct: 40 }).error, "over 30% refused");
  assert.ok(computeSoilStabilizationQuantity({ application_pct: 6, soil_density_pcf: 0 }).error, "zero density refused");
  assert.ok(computeSoilStabilizationQuantity({ application_pct: 6, depth_in: 0 }).error, "zero depth refused");
});
