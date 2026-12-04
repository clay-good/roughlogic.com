// Power-factor correction billing savings: value-pin (calc-service.js).
//
// computePowerFactorBillingSavings: kVA = kW/pf; capacitor kVAR = kW x (tan(acos pf_old) -
//   tan(acos pf_new)); demand savings = kVA reduction x $/kVA-mo x 12; payback = cost/annual. Authored
//   from the power triangle, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePowerFactorBillingSavings as compute } from "../../calc-service.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 kW from PF 0.80 to 0.95, $5/kVA-mo, $3000 bank", () => {
  const r = compute({ real_power_kw: 100, pf_existing: 0.80, pf_target: 0.95, demand_per_kva_mo: 5, capacitor_cost: 3000 });
  assert.ok(near(r.kva_existing, 100 / 0.80), "125 kVA");
  assert.ok(near(r.kva_target, 100 / 0.95), "105.26 kVA");
  assert.ok(near(r.kva_reduction, 100 / 0.80 - 100 / 0.95), "19.74 kVA");
  assert.ok(near(r.kvar_needed, 100 * (Math.tan(Math.acos(0.80)) - Math.tan(Math.acos(0.95)))), "42.13 kVAR");
  assert.ok(near(r.annual_usd, (100 / 0.80 - 100 / 0.95) * 5 * 12), "$1184/yr");
  assert.ok(near(r.payback_years, 3000 / ((100 / 0.80 - 100 / 0.95) * 5 * 12)), "2.53 yr");
});

test("Guards: target not above existing, nonpositive real power", () => {
  assert.ok(compute({ real_power_kw: 100, pf_existing: 0.95, pf_target: 0.95, demand_per_kva_mo: 5 }).error, "target > existing");
  assert.ok(compute({ real_power_kw: 0, pf_existing: 0.80, pf_target: 0.95 }).error, "kW > 0");
});
