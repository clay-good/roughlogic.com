// Pour cost: value-pin (calc-kitchen.js).
//
// computePourCost: pours per bottle = bottle size ml / (pour oz x 29.5735295625 ml/oz); cost per pour =
//   bottle cost / pours; drink cost = cost per pour + per-drink add; suggested price = drink cost /
//   (target pour cost % / 100). Only the generic sweeps drove it. The exact ml-per-oz, the pour count,
//   and the target-markup price are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePourCost } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const ML_PER_OZ = 29.5735295625;

test("$25 bottle, 750 ml, 1.5 oz pour, 18% target", () => {
  const r = computePourCost({ bottle_cost: 25, bottle_size_ml: 750, pour_size_oz: 1.5, target_pour_cost_pct: 18 });
  assert.ok(near(r.pours_per_bottle, 750 / (1.5 * ML_PER_OZ)), "bottle ml / pour ml");
  assert.ok(near(r.cost_per_pour, 25 / (750 / (1.5 * ML_PER_OZ))), "bottle cost / pours");
  assert.ok(near(r.drink_cost, r.cost_per_pour), "no add -> drink cost = cost per pour");
  assert.ok(near(r.suggested_price, r.drink_cost / 0.18), "price = cost / target%");
  assert.ok(r.pours_per_bottle > 16.9 && r.pours_per_bottle < 16.91, "~16.9 pours");
});

test("A per-drink add raises the drink cost and the price", () => {
  const plain = computePourCost({ bottle_cost: 25, bottle_size_ml: 750, pour_size_oz: 1.5, target_pour_cost_pct: 18 });
  const garnished = computePourCost({ bottle_cost: 25, bottle_size_ml: 750, pour_size_oz: 1.5, target_pour_cost_pct: 18, other_cost_per_drink: 0.50 });
  assert.ok(near(garnished.drink_cost, plain.drink_cost + 0.50), "add flows into drink cost");
  assert.ok(garnished.suggested_price > plain.suggested_price);
});

test("Guards: non-positive bottle cost/size/pour, non-positive target", () => {
  assert.ok(computePourCost({ bottle_cost: 0, bottle_size_ml: 750, pour_size_oz: 1.5, target_pour_cost_pct: 18 }).error, "zero bottle cost refused");
  assert.ok(computePourCost({ bottle_cost: 25, bottle_size_ml: 750, pour_size_oz: 1.5, target_pour_cost_pct: 0 }).error, "zero target refused");
});
