// Equipment owning + operating hourly rate (CAT/AED method): value-pin (calc-contractorfinance.js).
//
// computeEquipmentHourlyRate: owning = straight-line depreciation (P - S)/life + the interest/insurance/
//   tax carry; the carry uses the average annual investment [P(N+1) + S(N-1)]/(2N) (Caterpillar
//   Performance Handbook Sec. 20), N = life/annual hours, times IIT% / annual hours. operating =
//   fuel gph x price + maintenance + wear. Authored from the CAT handbook method, not the code. Only
//   the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEquipmentHourlyRate as compute } from "../../calc-contractorfinance.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("owning + operating rate from the CAT average-investment carry", () => {
  const r = compute({ purchase: 100000, salvage: 10000, life_hr: 10000, annual_hr: 2000, iit_pct: 10, fuel_gph: 5, fuel_price: 4, maint_hr: 8, wear_hr: 6 });
  assert.ok(near(r.deprec_hr, 9), "(100000 - 10000) / 10000");
  // N = 10000/2000 = 5; avg investment = [100000*6 + 10000*4] / (2*5) = 640000/10
  assert.ok(near(r.avg_investment, 64000), "CAT [P(N+1)+S(N-1)]/2N");
  assert.ok(near(r.iit_hr, 3.2), "0.10 * 64000 / 2000");
  assert.ok(near(r.owning_hr, 12.2), "9 + 3.2");
  assert.ok(near(r.operating_hr, 34), "5*4 + 8 + 6");
  assert.ok(near(r.total_hr, 46.2), "12.2 + 34");
});

test("the CAT carry exceeds the naive (P + S)/2 basis", () => {
  const r = compute({ purchase: 100000, salvage: 10000, life_hr: 10000, annual_hr: 2000, iit_pct: 10 });
  // naive average investment would be (100000 + 10000)/2 = 55000; the CAT figure is higher
  assert.ok(r.avg_investment > 55000, "64000 > 55000");
});
