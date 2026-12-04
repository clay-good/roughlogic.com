// Motor operating cost (input kW -> annual kWh -> cost): value-pin (calc-motor.js).
//
// computeMotorOperatingCost: input_kW = HP x 0.746 x load / efficiency; annual kWh = input_kW x hours;
//   cost = kWh x rate. Only the generic sweeps drove it. Values authored from the energy relation, not the
//   code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorOperatingCost as compute } from "../../calc-motor.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("25 HP, 93% eff, 100% load, 4000 h/yr, $0.12/kWh", () => {
  const r = compute({ hp: 25, efficiency_pct: 93, load_factor_pct: 100, hours_per_year: 4000, rate_usd_per_kwh: 0.12 });
  assert.ok(near(r.input_kw, 25 * 0.746 / 0.93), "20.05 kW input");
  assert.ok(near(r.annual_kwh, 25 * 0.746 / 0.93 * 4000), "80,215 kWh/yr");
  assert.ok(near(r.annual_cost, 25 * 0.746 / 0.93 * 4000 * 0.12), "$9626/yr");
});

test("Guards: efficiency as a fraction, over 8760 hours", () => {
  assert.ok(compute({ hp: 25, efficiency_pct: 0.93, hours_per_year: 4000 }).error, "percent not fraction");
  assert.ok(compute({ hp: 25, efficiency_pct: 93, hours_per_year: 9000 }).error, "year is 8760 h");
});
