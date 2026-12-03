// Bound water to remove (gravimetric, IICRC S500): value-pin (calc-restoration.js).
//
// computeBoundWater: dry_mass = volume x dry_density; water_lb = dry_mass x (current_mc - goal_mc)/100
//   (moisture content on a dry-weight basis); water_gal = water_lb / 8.34 (lb per gal of water).
// Only the generic sweeps drove it. The dry-weight % basis and the 8.34 lb/gal are authored here,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoundWater } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 ft^3 softwood at 32 pcf, 40% -> 12% -> 89.6 lb, 10.74 gal", () => {
  const r = computeBoundWater({ material_volume_ft3: 10, dry_density_lb_ft3: 32, mc_current_pct: 40, mc_goal_pct: 12 });
  assert.equal(r.dry_mass_lb, 10 * 32, "dry mass = volume x dry density");
  assert.equal(r.dry_mass_lb, 320);
  assert.ok(near(r.water_lb, 320 * (40 - 12) / 100), "water = dry mass x (MC drop)/100");
  assert.ok(near(r.water_lb, 89.6));
  assert.ok(near(r.water_gal, 89.6 / 8.34), "gal = lb / 8.34");
  assert.ok(near(r.water_gal, 10.743405275779375));
});

test("Water to remove scales with the moisture-content drop and the dry mass", () => {
  const base = computeBoundWater({ material_volume_ft3: 10, dry_density_lb_ft3: 32, mc_current_pct: 40, mc_goal_pct: 12 });
  const biggerDrop = computeBoundWater({ material_volume_ft3: 10, dry_density_lb_ft3: 32, mc_current_pct: 68, mc_goal_pct: 12 });
  const denser = computeBoundWater({ material_volume_ft3: 10, dry_density_lb_ft3: 64, mc_current_pct: 40, mc_goal_pct: 12 });
  assert.ok(near(biggerDrop.water_lb, base.water_lb * 2), "twice the MC drop, twice the water");
  assert.ok(near(denser.water_lb, base.water_lb * 2), "twice the dry density, twice the water");
});

test("Guards: non-positive volume/density, a goal at/above current, and a negative goal", () => {
  assert.ok(computeBoundWater({ material_volume_ft3: 0, dry_density_lb_ft3: 32, mc_current_pct: 40, mc_goal_pct: 12 }).error, "zero volume refused");
  assert.ok(computeBoundWater({ material_volume_ft3: 10, dry_density_lb_ft3: 32, mc_current_pct: 12, mc_goal_pct: 12 }).error, "goal equal to current refused");
  assert.ok(computeBoundWater({ material_volume_ft3: 10, dry_density_lb_ft3: 32, mc_current_pct: 40, mc_goal_pct: -5 }).error, "negative goal refused");
});
