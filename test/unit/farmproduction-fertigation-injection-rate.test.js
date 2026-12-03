// Fertigation / chemigation injection rate: value-pin (calc-farmproduction.js).
//
// computeFertigationInjectionRate: total product = rate(gal/acre) x acres; injection rate gph = total
//   / set hours; gpm = gph / 60. Only the generic sweeps drove it. The relation is authored here, not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFertigationInjectionRate as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 gal/acre over 40 acres in a 6-hour set -> 200 gal total, 33.3 gph, 0.556 gpm", () => {
  const r = compute({ product_rate_gal_per_acre: 5, area_acres: 40, set_time_hours: 6 });
  assert.ok(near(r.total_product_gal, 5 * 40), "rate x acres = 200 gal");
  assert.ok(near(r.injection_rate_gph, 200 / 6), "total / set hours = 33.33 gph");
  assert.ok(near(r.injection_rate_gpm, (200 / 6) / 60), "gph / 60 = 0.556 gpm");
});

test("A longer set spreads the same product at a lower rate", () => {
  const r = compute({ product_rate_gal_per_acre: 5, area_acres: 40, set_time_hours: 12 });
  assert.ok(near(r.injection_rate_gph, 200 / 12), "double the set, half the rate");
});

test("Guards: non-positive rate, area, set time", () => {
  assert.ok(compute({ product_rate_gal_per_acre: 0, area_acres: 40, set_time_hours: 6 }).error, "zero rate refused");
  assert.ok(compute({ product_rate_gal_per_acre: 5, area_acres: 0, set_time_hours: 6 }).error, "zero area refused");
  assert.ok(compute({ product_rate_gal_per_acre: 5, area_acres: 40, set_time_hours: 0 }).error, "zero set time refused");
});
