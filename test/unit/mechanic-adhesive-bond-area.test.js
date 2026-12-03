// Structural adhesive bond area and capacity (lap shear): value-pin (calc-mechanic.js).
//
// computeAdhesiveBondArea sizes a single-lap adhesive joint:
//   bond_area = length x width
//   capacity = bond_area x shear_strength
//   margin = capacity - required_load ; adequate when capacity >= required_load
//   length_for_required = required_load / (width x shear_strength)
//   elevated_capacity = bond_area x elevated_strength ; drop% = (1 - elevated/shear) x 100
// Only the generic sweeps drove it. The L x W area, the area x strength capacity, and the
// elevated-temperature drop are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAdhesiveBondArea } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 x 1 in overlap, 500 psi shear, 1000 lb need, 350 psi hot", () => {
  const r = computeAdhesiveBondArea({ bond_length_in: 2, bond_width_in: 1, shear_strength_psi: 500, required_load_lb: 1000, elevated_shear_strength_psi: 350 });
  assert.ok(near(r.bond_area_in2, 2 * 1), "area = length x width");
  assert.equal(r.bond_area_in2, 2);
  assert.ok(near(r.capacity_lb, 2 * 500), "capacity = area x shear");
  assert.equal(r.capacity_lb, 1000);
  assert.ok(near(r.margin_lb, 1000 - 1000), "margin = capacity - required");
  assert.equal(r.margin_lb, 0);
  assert.equal(r.adequate, true, "capacity >= required (equal) is adequate");
  assert.ok(near(r.length_for_required_in, 1000 / (1 * 500)), "length = required / (width x shear)");
  assert.equal(r.length_for_required_in, 2);
  assert.ok(near(r.elevated_capacity_lb, 2 * 350), "elevated capacity = area x elevated shear");
  assert.equal(r.elevated_capacity_lb, 700);
  assert.ok(near(r.elevated_drop_pct, (1 - 350 / 500) * 100), "drop% = (1 - elevated/shear) x 100");
  assert.ok(near(r.elevated_drop_pct, 30), "a 350/500 psi joint loses 30% of its strength hot");
});

test("Capacity is linear in both area and shear strength", () => {
  const base = computeAdhesiveBondArea({ bond_length_in: 2, bond_width_in: 1, shear_strength_psi: 500, required_load_lb: 100 });
  const wider = computeAdhesiveBondArea({ bond_length_in: 2, bond_width_in: 2, shear_strength_psi: 500, required_load_lb: 100 });
  const stronger = computeAdhesiveBondArea({ bond_length_in: 2, bond_width_in: 1, shear_strength_psi: 1000, required_load_lb: 100 });
  assert.ok(near(wider.capacity_lb, base.capacity_lb * 2), "2x width -> 2x capacity");
  assert.ok(near(stronger.capacity_lb, base.capacity_lb * 2), "2x shear -> 2x capacity");
});

test("A load beyond capacity is reported inadequate with a negative margin", () => {
  const r = computeAdhesiveBondArea({ bond_length_in: 1, bond_width_in: 1, shear_strength_psi: 500, required_load_lb: 1000 });
  assert.equal(r.capacity_lb, 500);
  assert.equal(r.adequate, false);
  assert.ok(r.margin_lb < 0, "margin is negative when under-strength");
  assert.ok(near(r.length_for_required_in, 1000 / (1 * 500)), "names the overlap that would carry the load");
});

test("Guards: non-positive length, width, or shear strength are refused", () => {
  assert.ok(computeAdhesiveBondArea({ bond_length_in: 0, bond_width_in: 1, shear_strength_psi: 500, required_load_lb: 100 }).error, "zero overlap refused");
  assert.ok(computeAdhesiveBondArea({ bond_length_in: 2, bond_width_in: 0, shear_strength_psi: 500, required_load_lb: 100 }).error, "zero width refused");
  assert.ok(computeAdhesiveBondArea({ bond_length_in: 2, bond_width_in: 1, shear_strength_psi: 0, required_load_lb: 100 }).error, "zero shear strength refused");
});
