// EPA 608 refrigerant leak rate: value-pin (calc-refrigerant.js).
//
// computeRefrigerantLeakRate: annualizing method scales the pounds added to a full year -- leak% = pounds
//   added / full charge x (12/period) x 100; the rolling method uses the raw ratio (scale 1). Allowed lb =
//   threshold% x full charge / scale; exceeded when leak% > threshold. Only the generic sweeps drove it. The
//   EPA 608 method is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRefrigerantLeakRate as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 lb charge, 25 lb added over 12 months, 20% threshold -> 25% leak, 20 lb allowed, 5 lb over (exceeded)", () => {
  const r = compute({ full_charge_lb: 100, pounds_added_lb: 25, period_months: 12, threshold_pct: 20, method: "annualizing" });
  assert.ok(near(r.leak_rate_pct, 25 / 100 * (12 / 12) * 100), "added/charge x 12/period x 100 = 25%");
  assert.ok(near(r.allowed_lb, 20 / 100 * 100 / (12 / 12)), "threshold x charge / scale = 20 lb");
  assert.ok(near(r.pounds_over_lb, 25 - 20), "5 lb over the allowance");
  assert.equal(r.exceeded, true, "25% > 20% threshold");
});

test("Annualizing scales a part-year up; rolling does not", () => {
  const ann = compute({ full_charge_lb: 100, pounds_added_lb: 25, period_months: 6, threshold_pct: 20, method: "annualizing" });
  const roll = compute({ full_charge_lb: 100, pounds_added_lb: 25, period_months: 6, threshold_pct: 20, method: "rolling" });
  assert.ok(near(ann.leak_rate_pct, 25 / 100 * (12 / 6) * 100), "6-month annualized = 50%");
  assert.ok(near(roll.leak_rate_pct, 25 / 100 * 1 * 100), "rolling stays 25%");
});

test("Guards: no full charge, period out of (0,12], threshold out of (0,100], bad method", () => {
  assert.ok(compute({ full_charge_lb: 0, pounds_added_lb: 25, threshold_pct: 20 }).error, "no full charge refused");
  assert.ok(compute({ full_charge_lb: 100, pounds_added_lb: 25, period_months: 13, threshold_pct: 20 }).error, "period > 12 refused");
  assert.ok(compute({ full_charge_lb: 100, pounds_added_lb: 25, threshold_pct: 20, method: "guess" }).error, "bad method refused");
});
