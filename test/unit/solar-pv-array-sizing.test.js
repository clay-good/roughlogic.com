// PV array sizing: value-pin (calc-solar.js).
//
// computePvArraySizing inverts the NREL PVWatts energy model: specific yield = PSH x 365 x PR
//   (kWh per kWp), and the DC nameplate for a target annual energy = target / specific yield.
//   Authored from the PVWatts relation, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePvArraySizing as compute } from "../../calc-solar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 kWh/yr at 5.0 PSH, PR 0.77", () => {
  const r = compute({ target_annual_kwh: 10000, psh: 5.0, perf_ratio: 0.77 });
  assert.ok(near(r.specific_yield, 5.0 * 365 * 0.77), "5 x 365 x 0.77 = 1405.25 kWh/kWp");
  assert.ok(near(r.dc_kw, 10000 / (5.0 * 365 * 0.77)), "10000 / 1405.25 = 7.116 kW");
  assert.ok(near(r.monthly_kwh_avg, 10000 / 12), "833.33 kWh/mo");
});

test("Sizing is the inverse of yield: feeding dc back reproduces the target", () => {
  const r = compute({ target_annual_kwh: 10000, psh: 5.0, perf_ratio: 0.77 });
  assert.ok(near(r.dc_kw * r.specific_yield, 10000), "dc x specific yield = target");
});

test("Guards: PR above 1, nonpositive PSH", () => {
  assert.ok(compute({ target_annual_kwh: 10000, psh: 5.0, perf_ratio: 1.2 }).error, "PR in (0,1]");
  assert.ok(compute({ target_annual_kwh: 10000, psh: 0, perf_ratio: 0.77 }).error, "PSH > 0");
});
