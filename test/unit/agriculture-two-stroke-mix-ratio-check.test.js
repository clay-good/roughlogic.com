// Two-stroke mix ratio check (inverse): value-pin (calc-agriculture.js).
//
// computeTwoStrokeMixRatioCheck: the achieved gas:oil ratio from the oil actually poured,
//   ratio = fuel volume / oil volume (1 US gallon = 128 fl oz), flagged against a target with a +/-5%
//   band. Only the generic sweeps drove it. The inverse and the lean/rich verdicts are authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTwoStrokeMixRatioCheck as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1 gal + 2.56 fl oz oil -> exactly 50:1, on spec", () => {
  const r = compute({ fuel_amount: 1, fuel_unit: "gallon", oil_amount: 2.56, target_ratio: 50 });
  assert.ok(near(r.ratio, 128 / 2.56), "ratio = fuel oz / oil oz = 50");
  assert.ok(near(r.ratio, 50), "50:1");
  assert.ok(near(r.oz_per_gallon, 128 / 50), "2.56 oz/gal");
  assert.ok(/on spec/.test(r.verdict), "within 5% of target");
});

test("Too little oil reads LEAN (higher X:1); too much reads RICH", () => {
  const lean = compute({ fuel_amount: 1, fuel_unit: "gallon", oil_amount: 2.0, target_ratio: 50 });
  assert.ok(near(lean.ratio, 128 / 2.0), "64:1");
  assert.ok(/LEAN/.test(lean.verdict), "64:1 vs 50:1 is lean");
  const rich = compute({ fuel_amount: 1, fuel_unit: "gallon", oil_amount: 3.5, target_ratio: 50 });
  assert.ok(near(rich.ratio, 128 / 3.5), "36.57:1");
  assert.ok(/RICH/.test(rich.verdict), "36.6:1 vs 50:1 is rich");
});

test("Liters use mL: 5 L + 100 mL -> 50:1", () => {
  const r = compute({ fuel_amount: 5, fuel_unit: "liter", oil_amount: 100, target_ratio: 50 });
  assert.ok(near(r.ratio, 5 * 1000 / 100), "ratio = fuel mL / oil mL = 50");
});

test("Guards: non-positive fuel or oil, bad unit", () => {
  assert.ok(compute({ fuel_amount: 0, oil_amount: 2.56 }).error, "zero fuel refused");
  assert.ok(compute({ fuel_amount: 1, oil_amount: 0 }).error, "zero oil refused");
  assert.ok(compute({ fuel_amount: 1, oil_amount: 2.56, fuel_unit: "pint" }).error, "bad unit refused");
});
