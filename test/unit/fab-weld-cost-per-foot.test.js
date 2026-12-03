// Weld cost per foot: value-pin (calc-fab.js).
//
// computeWeldCostPerFoot: consumable/ft = deposit / deposition efficiency; filler cost = consumable x
//   $/lb; arc hr/ft = deposit / deposition rate; labor hr/ft = arc hr / operating factor; total =
//   filler + labor + gas (standard welding-cost estimating). Only the generic sweeps drove it. The
//   cost build-up is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWeldCostPerFoot as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.1 lb/ft at 95% eff, $3/lb, 8 lb/hr, 30% op factor, $60/hr labor, $0.20 gas", () => {
  const r = compute({ deposit_lb_per_ft: 0.1, deposition_eff_pct: 95, filler_cost_per_lb: 3, deposition_rate_lb_hr: 8, operating_factor_pct: 30, labor_rate_per_hr: 60, gas_cost_per_ft: 0.2 });
  assert.ok(near(r.consumable_lb_per_ft, 0.1 / 0.95), "deposit / eff = 0.10526 lb/ft");
  assert.ok(near(r.filler_cost_ft, (0.1 / 0.95) * 3), "consumable x $/lb = 0.3158");
  assert.ok(near(r.arc_hr_per_ft, 0.1 / 8), "deposit / rate = 0.0125 hr");
  assert.ok(near(r.labor_hr_per_ft, (0.1 / 8) / 0.3), "arc / op factor = 0.04167 hr");
  assert.ok(near(r.labor_cost_ft, ((0.1 / 8) / 0.3) * 60), "labor hr x rate = 2.50");
  assert.ok(near(r.total_cost_ft, (0.1 / 0.95) * 3 + ((0.1 / 8) / 0.3) * 60 + 0.2), "filler + labor + gas = 3.0158");
});

test("A lower operating factor raises the labor hours (idle time between arcs)", () => {
  const r20 = compute({ deposit_lb_per_ft: 0.1, deposition_rate_lb_hr: 8, operating_factor_pct: 20, labor_rate_per_hr: 60 });
  const r40 = compute({ deposit_lb_per_ft: 0.1, deposition_rate_lb_hr: 8, operating_factor_pct: 40, labor_rate_per_hr: 60 });
  assert.ok(near(r20.labor_hr_per_ft, 2 * r40.labor_hr_per_ft), "20% factor is twice the clock time of 40%");
});

test("Guards: a fraction in a percent field, a negative entry, non-positive deposit/rate", () => {
  assert.ok(compute({ deposit_lb_per_ft: 0.1, deposition_eff_pct: 0.95, deposition_rate_lb_hr: 8, operating_factor_pct: 30 }).error, "0.95 fraction refused");
  assert.ok(compute({ deposit_lb_per_ft: -0.1, deposition_rate_lb_hr: 8, operating_factor_pct: 30 }).error, "negative deposit refused");
  assert.ok(compute({ deposit_lb_per_ft: 0.1, deposition_rate_lb_hr: 0, operating_factor_pct: 30 }).error, "zero rate refused");
  assert.ok(compute({ deposit_lb_per_ft: 0.1, deposition_rate_lb_hr: 8, operating_factor_pct: 150 }).error, "op factor > 100 refused");
});
