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

test("Module count: DC / module nameplate, rounded up to whole modules", () => {
  // 10,000 kWh/yr at 5 PSH, PR 0.77 needs 7.116 kW; at 400 W that is 17.79 -> 18 modules (7.2 kW installed).
  const r = compute({ target_annual_kwh: 10000, psh: 5.0, perf_ratio: 0.77, module_w: 400 });
  assert.equal(r.module_count, 18);
  assert.ok(near(r.installed_dc_kw, 7.2));
  assert.ok(r.installed_dc_kw >= r.dc_kw, "rounding up never under-sizes the array");
  // A larger module takes fewer: 7.116 kW / 0.45 kW = 15.8 -> 16.
  assert.equal(compute({ target_annual_kwh: 10000, psh: 5.0, perf_ratio: 0.77, module_w: 450 }).module_count, 16);
  // An exact multiple does not round up an extra module: 1405.25 kWh/yr is exactly 1 kW = 4 x 250 W.
  assert.equal(compute({ target_annual_kwh: 1405.25, psh: 5.0, perf_ratio: 0.77, module_w: 250 }).module_count, 4);
  // The default module is 400 W.
  assert.equal(compute({ target_annual_kwh: 10000, psh: 5.0, perf_ratio: 0.77 }).module_count, 18);
  assert.ok(compute({ target_annual_kwh: 10000, module_w: 0 }).error);
  assert.ok(compute({ target_annual_kwh: 10000, module_w: 1001 }).error);
});
