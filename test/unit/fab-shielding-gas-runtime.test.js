// Shielding-gas runtime, cylinder count, and cost: value-pin (calc-fab.js).
//
// computeShieldingGasRuntime: gas used = flow(cfh) x arc-on(min) / 60; runtime per cylinder =
//   cylinder volume / flow; cylinders = ceil(gas used / cylinder); job cost = (gas used / cylinder) x
//   cost (torch/regulator flow charts). Only the generic sweeps drove it. The arithmetic is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShieldingGasRuntime as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("35 cfh for 120 arc-min from a 251 ft3 cylinder -> 70 ft3 used, 7.17 hr/cyl, 1 cylinder", () => {
  const r = compute({ flow_cfh: 35, arc_on_min: 120, cylinder_ft3: 251 });
  assert.ok(near(r.gas_used_ft3, 35 * 120 / 60), "flow x arc-on / 60 = 70 ft3");
  assert.ok(near(r.runtime_hr_per_cyl, 251 / 35), "cylinder / flow = 7.17 hr");
  assert.equal(r.cylinders_needed, 1, "ceil(70 / 251) = 1");
  assert.equal(r.job_gas_cost, null, "no cost given -> null");
});

test("Cost prorates by the fraction of a cylinder used", () => {
  const r = compute({ flow_cfh: 35, arc_on_min: 120, cylinder_ft3: 251, gas_cost: 300 });
  assert.ok(near(r.job_gas_cost, (70 / 251) * 300), "(gas used / cylinder) x cost = 83.67");
});

test("Guards: flow, arc-on, and cylinder volume all positive", () => {
  assert.ok(compute({ flow_cfh: 0, arc_on_min: 120, cylinder_ft3: 251 }).error, "zero flow refused");
  assert.ok(compute({ flow_cfh: 35, arc_on_min: 0, cylinder_ft3: 251 }).error, "zero arc-on refused");
  assert.ok(compute({ flow_cfh: 35, arc_on_min: 120, cylinder_ft3: 0 }).error, "zero cylinder refused");
});
