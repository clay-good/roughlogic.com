// Hot-holding electrical demand: value-pin (calc-kitchen.js).
//
// computeHotHoldingEnergy: connected kW = sum(kw x qty); demand = max(connected x diversity, two
//   largest units); amps = demand kW x 1000 / (V x sqrt(3) three-phase, V single); sensible = demand
//   x 3412 Btu/h; tons = sensible / 12,000. Only the generic sweeps drove it. The diversified load, the
//   three-phase denominator, and the 3412 Btu/h-per-kW are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHotHoldingEnergy } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Four 1.5 kW + two 3 kW units, 0.65 diversity, 208 V three-phase", () => {
  const r = computeHotHoldingEnergy({ equipment: [{ kw: 1.5, qty: 4 }, { kw: 3, qty: 2 }], diversity_factor: 0.65, voltage: 208, phase: "three" });
  assert.equal(r.connected_kw, 12, "sum kw x qty");
  assert.ok(near(r.diversified_kw, 12 * 0.65), "connected x diversity");
  assert.equal(r.two_largest_kw, 6, "3 + 3");
  assert.ok(near(r.demand_kw, Math.max(12 * 0.65, 6)), "max of diversified and two largest");
  assert.ok(near(r.demand_amps, 7.8 * 1000 / (208 * Math.sqrt(3))), "three-phase amps");
  assert.ok(near(r.sensible_btuh, 7.8 * 3412), "3412 Btu/h per kW");
  assert.ok(near(r.tons, 7.8 * 3412 / 12000), "sensible / 12,000");
});

test("Single-phase drops the sqrt(3) from the denominator", () => {
  const r = computeHotHoldingEnergy({ equipment: [{ kw: 2, qty: 3 }], diversity_factor: 0.8, voltage: 240, phase: "single" });
  assert.ok(near(r.demand_amps, r.demand_kw * 1000 / 240), "single-phase amps");
});

test("Guards: empty list, diversity outside (0,1], bad phase", () => {
  assert.ok(computeHotHoldingEnergy({ equipment: [], diversity_factor: 0.65 }).error, "empty list refused");
  assert.ok(computeHotHoldingEnergy({ equipment: [{ kw: 1.5, qty: 4 }], diversity_factor: 1.5 }).error, "diversity over 1 refused");
  assert.ok(computeHotHoldingEnergy({ equipment: [{ kw: 1.5, qty: 4 }], diversity_factor: 0.65, phase: "two" }).error, "bad phase refused");
});
