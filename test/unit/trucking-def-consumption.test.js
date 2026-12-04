// DEF (diesel exhaust fluid) consumption and range: value-pin (calc-trucking.js).
//
// computeDefConsumption: DEF is metered into the SCR at a small percent of diesel burned -- def_used =
//   diesel x dose/100; a full DEF tank covers diesel = def_tank / (dose/100), and at the truck's mpg that is
//   the range on one DEF fill. Only the generic sweeps drove it. The dosing relation is authored here, not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDefConsumption as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 gal diesel at 2.5% dose, 6 gal DEF tank, 7 mpg -> 2.5 gal DEF, 240 gal diesel per DEF fill, 1680 mi", () => {
  const r = compute({ diesel_gal: 100, mpg: 7, dose_pct: 2.5, def_tank_gal: 6 });
  assert.ok(near(r.diesel_gal_used, 100), "diesel given directly");
  assert.ok(near(r.def_used_gal, 100 * 2.5 / 100), "diesel x dose/100 = 2.5 gal");
  assert.ok(near(r.diesel_per_def_gal, 6 / (2.5 / 100)), "tank / (dose/100) = 240 gal diesel");
  assert.ok(near(r.range_mi, 240 * 7), "240 gal x 7 mpg = 1680 mi on one DEF fill");
});

test("Given trip miles and mpg, diesel is derived miles/mpg", () => {
  const r = compute({ trip_miles: 700, mpg: 7, dose_pct: 2.5, def_tank_gal: 6 });
  assert.ok(near(r.diesel_gal_used, 700 / 7), "100 gal from miles/mpg");
  assert.ok(near(r.def_used_gal, (700 / 7) * 2.5 / 100), "2.5 gal DEF");
});

test("A higher dose rate burns DEF faster and shortens the range on one fill", () => {
  const lo = compute({ diesel_gal: 100, mpg: 7, dose_pct: 2, def_tank_gal: 6 }).range_mi;
  const hi = compute({ diesel_gal: 100, mpg: 7, dose_pct: 5, def_tank_gal: 6 }).range_mi;
  assert.ok(hi < lo, "5% dose -> shorter DEF range than 2%");
});

test("Guards: dose as a fraction or over range, negative diesel, zero tank", () => {
  assert.ok(compute({ diesel_gal: 100, mpg: 7, dose_pct: 0.025, def_tank_gal: 6 }).error, "fraction refused");
  assert.ok(compute({ diesel_gal: 100, mpg: 7, dose_pct: 250, def_tank_gal: 6 }).error, "250% refused");
  assert.ok(compute({ diesel_gal: -1, mpg: 7, dose_pct: 2.5, def_tank_gal: 6 }).error, "negative diesel refused");
  assert.ok(compute({ diesel_gal: 100, mpg: 7, dose_pct: 2.5, def_tank_gal: 0 }).error, "zero tank refused");
});
