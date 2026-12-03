// Condensate production and drain sizing (IMC 307): value-pin (calc-hvacservice.js).
//
// computeCondensateDrain: rate = tons x pints_per_ton_hr (a field estimate, ~2-4 pints/ton-hr);
//   gph = pints / 8 (pints per gallon). The minimum manifolded-drain size steps by equipment
//   capacity from IMC Table 307.2.2 (3/4 in <=20 t, 1 in <=40, 1-1/4 <=90, 1-1/2 <=125, 2 <=250).
//   The line slopes not less than 1/8 in/ft, so fall = run x slope. Only the generic sweeps drove it.
//   The per-pint conversion and the fall are authored here; the code-table steps are checked at
//   their IMC boundaries.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCondensateDrain } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 tons at 3 pints/ton-hr, 50 ft run at 1/8 in/ft -> 15 pints/hr, 1.875 gph, 3/4 in, 6.25 in fall", () => {
  const r = computeCondensateDrain({ tons: 5, pints_per_ton_hr: 3, run_ft: 50, slope_in_per_ft: 0.125 });
  assert.equal(r.rate_pints_hr, 15, "rate = tons x pints/ton-hr");
  assert.ok(near(r.rate_gph, 15 / 8), "gph = pints / 8");
  assert.equal(r.rate_gph, 1.875);
  assert.equal(r.min_size_in, 0.75, "<= 20 tons -> 3/4 in (IMC 307.2.2)");
  assert.ok(near(r.fall_in, 50 * 0.125), "fall = run x slope");
  assert.equal(r.fall_in, 6.25);
});

test("IMC Table 307.2.2 size steps at the capacity boundaries", () => {
  assert.equal(computeCondensateDrain({ tons: 20 }).min_size_in, 0.75);
  assert.equal(computeCondensateDrain({ tons: 40 }).min_size_in, 1.0);
  assert.equal(computeCondensateDrain({ tons: 90 }).min_size_in, 1.25);
  assert.equal(computeCondensateDrain({ tons: 125 }).min_size_in, 1.5);
  assert.equal(computeCondensateDrain({ tons: 250 }).min_size_in, 2.0);
  assert.ok(computeCondensateDrain({ tons: 300 }).error, "over 250 tons: table stops, refused");
});

test("Rate is linear in tons and in the per-ton rate", () => {
  const base = computeCondensateDrain({ tons: 5, pints_per_ton_hr: 3 });
  const dbl = computeCondensateDrain({ tons: 10, pints_per_ton_hr: 3 });
  const wet = computeCondensateDrain({ tons: 5, pints_per_ton_hr: 6 });
  assert.ok(near(dbl.rate_pints_hr, base.rate_pints_hr * 2), "twice the tons, twice the water");
  assert.ok(near(wet.rate_pints_hr, base.rate_pints_hr * 2), "twice the per-ton rate, twice the water");
});

test("Guards: non-positive tons or rate, negative run or slope", () => {
  assert.ok(computeCondensateDrain({ tons: 0, pints_per_ton_hr: 3 }).error, "zero tons refused");
  assert.ok(computeCondensateDrain({ tons: 5, pints_per_ton_hr: 0 }).error, "zero rate refused");
  assert.ok(computeCondensateDrain({ tons: 5, pints_per_ton_hr: 3, run_ft: -1 }).error, "negative run refused");
  assert.ok(computeCondensateDrain({ tons: 5, pints_per_ton_hr: 3, slope_in_per_ft: -1 }).error, "negative slope refused");
});
