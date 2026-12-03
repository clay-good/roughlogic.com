// Drink ABV after ice-melt dilution: value-pin (calc-kitchen.js).
//
// computeDrinkAbvDilution: pure alcohol oz = volume x ABV/100; dilution water = volume x method%/100
//   (shaken 28, stirred 23, rocks 15, neat 0); final volume = volume + water; final ABV = alcohol /
//   final volume x 100; standard drinks = alcohol / 0.6. Only the generic sweeps drove it. The alcohol
//   volume, the method dilution, and the 0.6 oz standard drink are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDrinkAbvDilution } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3 oz at 30% ABV, stirred (23% melt) -> ~24.4% final, 1.5 standard drinks", () => {
  const r = computeDrinkAbvDilution({ total_volume_oz: 3, weighted_abv_pct: 30, method: "stirred" });
  assert.equal(r.method_pct, 23);
  assert.ok(near(r.pure_alcohol_oz, 3 * 30 / 100), "alcohol = vol x ABV");
  assert.ok(near(r.dilution_water_oz, 3 * 23 / 100), "water = vol x method%");
  assert.ok(near(r.final_volume_oz, 3 + 3 * 23 / 100));
  assert.ok(near(r.final_abv_pct, (3 * 0.30) / (3 + 3 * 0.23) * 100), "final ABV");
  assert.ok(near(r.standard_drinks, (3 * 0.30) / 0.6), "0.6 oz per standard drink");
});

test("Shaken adds more water and lowers the ABV more than stirred", () => {
  const stir = computeDrinkAbvDilution({ total_volume_oz: 3, weighted_abv_pct: 30, method: "stirred" });
  const shake = computeDrinkAbvDilution({ total_volume_oz: 3, weighted_abv_pct: 30, method: "shaken" });
  assert.equal(shake.method_pct, 28);
  assert.ok(shake.final_abv_pct < stir.final_abv_pct, "more melt, lower ABV");
});

test("An explicit dilution percent overrides the method; guards reject bad inputs", () => {
  const r = computeDrinkAbvDilution({ total_volume_oz: 3, weighted_abv_pct: 30, dilution_pct: 10 });
  assert.equal(r.method_pct, 10, "override wins");
  assert.ok(computeDrinkAbvDilution({ total_volume_oz: 0, weighted_abv_pct: 30, method: "stirred" }).error, "zero volume refused");
  assert.ok(computeDrinkAbvDilution({ total_volume_oz: 3, weighted_abv_pct: 30, method: "blended" }).error, "unknown method refused");
});
