// Grain drying energy and propane: value-pin (calc-farmproduction.js).
//
// computeGrainDryingEnergy: weight = bushels x lb/bu; water removed = weight x (Mi - Mf) / (100 - Mf)
//   (wet-basis shrink); energy = water x Btu/lb; propane = energy / 91500 Btu/gal. Only the generic
//   sweeps drove it. The balance is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGrainDryingEnergy as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 bu corn (56 lb), 20 -> 15%, 1500 Btu/lb -> 3294 lb water, 54 gal propane", () => {
  const r = compute({ bushels: 1000, lb_per_bushel: 56, mi_percent: 20, mf_percent: 15, btu_per_lb: 1500 });
  assert.ok(near(r.weight_lb, 1000 * 56), "56000 lb");
  assert.ok(near(r.water_lb, 56000 * (20 - 15) / (100 - 15)), "weight x (Mi-Mf)/(100-Mf) = 3294 lb");
  assert.ok(near(r.energy_btu, r.water_lb * 1500), "water x Btu/lb");
  assert.ok(near(r.propane_gal, r.energy_btu / 91500), "energy / 91500 = 54.0 gal");
  assert.equal(r.cost_usd, null, "no price -> null");
});

test("Propane cost prorates with the price when given", () => {
  const r = compute({ bushels: 1000, lb_per_bushel: 56, mi_percent: 20, mf_percent: 15, price_per_gal: 2 });
  assert.ok(near(r.cost_usd, r.propane_gal * 2), "gal x price");
});

test("Guards: initial moisture >= 100, initial not above final, non-positive bushels/test weight", () => {
  assert.ok(compute({ bushels: 1000, lb_per_bushel: 56, mi_percent: 100, mf_percent: 15 }).error, "Mi >= 100 refused");
  assert.ok(compute({ bushels: 1000, lb_per_bushel: 56, mi_percent: 15, mf_percent: 20 }).error, "Mi <= Mf refused");
  assert.ok(compute({ bushels: 0, lb_per_bushel: 56, mi_percent: 20, mf_percent: 15 }).error, "zero bushels refused");
  assert.ok(compute({ bushels: 1000, lb_per_bushel: 0, mi_percent: 20, mf_percent: 15 }).error, "zero test weight refused");
});
