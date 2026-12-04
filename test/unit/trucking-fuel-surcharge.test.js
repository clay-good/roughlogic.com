// Fuel surcharge: value-pin (calc-trucking.js).
//
// computeFuelSurcharge: the standard surcharge pegs a base price and pays (current - base)/mpg_peg per mile
//   above it, zero below; total = per-mile x loaded miles. A lower MPG peg pays more (it assumes a thirstier
//   truck). Only the generic sweeps drove it. The relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFuelSurcharge as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$4.00 current, $3.00 base, 6 mpg peg, 500 loaded mi -> $0.1667/mi, $83.33 total", () => {
  const r = compute({ current_fuel_price: 4.00, base_fuel_price: 3.00, mpg_peg: 6, loaded_miles: 500 });
  assert.ok(near(r.fsc_per_mile, (4.00 - 3.00) / 6), "(current - base)/mpg peg");
  assert.ok(near(r.fsc_total, (4.00 - 3.00) / 6 * 500), "per-mile x loaded miles = $83.33");
});

test("At or below the pegged base the surcharge is zero", () => {
  const r = compute({ current_fuel_price: 2.90, base_fuel_price: 3.00, mpg_peg: 6, loaded_miles: 500 });
  assert.ok(near(r.fsc_per_mile, 0), "no surcharge below base");
  assert.ok(near(r.fsc_total, 0));
});

test("A lower MPG peg pays a higher surcharge (assumes a thirstier truck)", () => {
  const low = compute({ current_fuel_price: 4.00, base_fuel_price: 3.00, mpg_peg: 5, loaded_miles: 500 }).fsc_per_mile;
  const high = compute({ current_fuel_price: 4.00, base_fuel_price: 3.00, mpg_peg: 7, loaded_miles: 500 }).fsc_per_mile;
  assert.ok(low > high, "5 mpg peg pays more per mile than 7");
});

test("Guards: non-positive prices or mpg peg, negative miles", () => {
  assert.ok(compute({ current_fuel_price: 0, base_fuel_price: 3, mpg_peg: 6, loaded_miles: 500 }).error, "zero current refused");
  assert.ok(compute({ current_fuel_price: 4, base_fuel_price: 3, mpg_peg: 0, loaded_miles: 500 }).error, "zero peg refused");
  assert.ok(compute({ current_fuel_price: 4, base_fuel_price: 3, mpg_peg: 6, loaded_miles: -1 }).error, "negative miles refused");
});
