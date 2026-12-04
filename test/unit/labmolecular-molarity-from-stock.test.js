// Molarity of a concentrated liquid reagent: value-pin (calc-labmolecular.js).
//
// computeMolarityFromStock: standard reagent prep. stock_M = 10 x purity_pct x density / MW (the 10 turns
//   g per 100 mL into g per litre); volume to draw for a dilution = target_M x final_volume / stock_M.
//   Expected values authored from those relations, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMolarityFromStock as compute } from "../../calc-labmolecular.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("concentrated HCl: 37% w/w, 1.19 g/mL, MW 36.46, diluting to 1.0 M in 1 L", () => {
  const r = compute({ purity_pct: 37, density_g_ml: 1.19, mol_weight: 36.46, target_m: 1.0, final_volume_ml: 1000 });
  const stock = 10 * 37 * 1.19 / 36.46;
  assert.ok(near(r.stock_m, stock), "~ 12.08 M stock");
  assert.ok(near(r.volume_to_draw_ml, 1.0 * 1000 / stock), "~ 82.81 mL to draw");
});

test("stock molarity alone when no dilution is requested", () => {
  const r = compute({ purity_pct: 37, density_g_ml: 1.19, mol_weight: 36.46 });
  assert.ok(near(r.stock_m, 10 * 37 * 1.19 / 36.46));
  assert.equal(r.volume_to_draw_ml, null);
});

test("you cannot concentrate by dilution (target above stock is rejected)", () => {
  assert.ok(compute({ purity_pct: 37, density_g_ml: 1.19, mol_weight: 36.46, target_m: 20, final_volume_ml: 1000 }).error);
});
