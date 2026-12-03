// Two-stroke fuel/oil mix: value-pin (calc-agriculture.js).
//
// computeTwoStrokeMix: oil volume = fuel volume / ratio (gas:oil by volume); 1 US gallon = 128 fl oz,
//   1 fl oz = 29.5735295625 mL. Only the generic sweeps drove it. The volume arithmetic is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTwoStrokeMix as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const ML_PER_OZ = 29.5735295625;

test("50:1, 1 US gallon -> 2.56 fl oz oil, 2.56 oz/gal, 20 mL/L", () => {
  const r = compute({ ratio: 50, fuel_amount: 1, fuel_unit: "gallon" });
  assert.ok(near(r.oil_oz, (1 / 50) * 128), "oz = (fuel/ratio) x 128 = 2.56");
  assert.ok(near(r.oil_oz, 2.56), "2.56 fl oz");
  assert.ok(near(r.oil_ml, 2.56 * ML_PER_OZ), "mL = oz x 29.5735");
  assert.ok(near(r.oz_per_gallon, 128 / 50), "2.56 oz/gal");
  assert.ok(near(r.ml_per_liter, 1000 / 50), "20 mL/L");
});

test("Liters dose by mL: 50:1, 5 L -> 100 mL oil", () => {
  const r = compute({ ratio: 50, fuel_amount: 5, fuel_unit: "liter" });
  assert.ok(near(r.oil_ml, (5 / 50) * 1000), "mL = (fuel/ratio) x 1000 = 100");
  assert.ok(near(r.oil_ml, 100), "100 mL");
  assert.ok(near(r.oil_oz, 100 / ML_PER_OZ), "3.3814 fl oz");
  assert.ok(near(r.ml_per_liter, 20), "20 mL/L at 50:1");
});

test("Guards: non-positive ratio, negative fuel, bad unit", () => {
  assert.ok(compute({ ratio: 0, fuel_amount: 1 }).error, "zero ratio refused");
  assert.ok(compute({ ratio: 50, fuel_amount: -1 }).error, "negative fuel refused");
  assert.ok(compute({ ratio: 50, fuel_amount: 1, fuel_unit: "quart" }).error, "bad unit refused");
});
