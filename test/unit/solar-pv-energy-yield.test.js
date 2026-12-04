// PV energy yield: value-pin (calc-solar.js).
//
// computePvEnergyYield is the NREL PVWatts energy model: annual energy = DC x PSH x 365 x PR;
//   specific yield = annual / DC; capacity factor = annual / (DC x 8760). Authored from the PVWatts
//   relation, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePvEnergyYield as compute } from "../../calc-solar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 kW DC at 5.0 PSH, PR 0.77", () => {
  const r = compute({ dc_kw: 10, psh: 5.0, perf_ratio: 0.77 });
  assert.ok(near(r.annual_kwh, 10 * 5.0 * 365 * 0.77), "10 x 5 x 365 x 0.77 = 14052.5 kWh");
  assert.ok(near(r.specific_yield, 5.0 * 365 * 0.77), "1405.25 kWh/kWp");
  assert.ok(near(r.capacity_factor, (10 * 5.0 * 365 * 0.77) / (10 * 8760)), "annual / (DC x 8760) = 0.1604");
  assert.ok(near(r.monthly_kwh_avg, (10 * 5.0 * 365 * 0.77) / 12), "1171.04 kWh/mo");
});

test("Specific yield is independent of array size", () => {
  const a = compute({ dc_kw: 10, psh: 5.0, perf_ratio: 0.77 });
  const b = compute({ dc_kw: 25, psh: 5.0, perf_ratio: 0.77 });
  assert.ok(near(a.specific_yield, b.specific_yield), "kWh/kWp set by PSH and PR only");
});

test("Guards: PSH over 24, nonpositive DC", () => {
  assert.ok(compute({ dc_kw: 10, psh: 30, perf_ratio: 0.77 }).error, "PSH <= 24");
  assert.ok(compute({ dc_kw: 0, psh: 5.0, perf_ratio: 0.77 }).error, "DC > 0");
});
