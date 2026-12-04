// EV charge cost: value-pin (calc-solar.js).
//
// computeEvChargeCost: energy to battery = capacity x (target - start)/100; grid energy = battery
//   energy / efficiency; cost = grid energy x rate; cost per stored kWh = rate / efficiency; cost per
//   mile = cost / (battery energy x mi/kWh). You pay at the meter, so the AC charging loss inflates the
//   draw. Authored from the energy accounting, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEvChargeCost as compute } from "../../calc-solar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("60 kWh pack 20->80% at $0.15/kWh, 88% eff, 3.5 mi/kWh", () => {
  const r = compute({ battery_capacity_kwh: 60, start_soc_pct: 20, target_soc_pct: 80, electricity_rate: 0.15, efficiency_pct: 88, miles_per_kwh: 3.5 });
  assert.ok(near(r.energy_to_battery_kwh, 36), "60 x 0.60 = 36 kWh to the pack");
  assert.ok(near(r.grid_energy_kwh, 36 / 0.88), "36 / 0.88 = 40.909 kWh at the meter");
  assert.ok(near(r.cost, (36 / 0.88) * 0.15), "40.909 x 0.15 = $6.136");
  assert.ok(near(r.cost_per_stored_kwh, 0.15 / 0.88), "rate / eff = $0.1705");
  assert.ok(near(r.cost_per_mile, ((36 / 0.88) * 0.15) / (36 * 3.5)), "cost / (36 x 3.5) = $0.0487/mi");
});

test("Loss raises the grid draw above the stored energy", () => {
  const r = compute({ battery_capacity_kwh: 60, start_soc_pct: 20, target_soc_pct: 80, electricity_rate: 0.15, efficiency_pct: 88 });
  assert.ok(r.grid_energy_kwh > r.energy_to_battery_kwh, "meter > pack by the 12% loss");
  assert.equal(r.cost_per_mile, null, "no mi/kWh -> no cost per mile");
});

test("Guards: target not above start, fraction typed into the percent field", () => {
  assert.ok(compute({ battery_capacity_kwh: 60, start_soc_pct: 80, target_soc_pct: 80, electricity_rate: 0.15 }).error, "target > start");
  assert.ok(compute({ battery_capacity_kwh: 60, start_soc_pct: 20, target_soc_pct: 80, electricity_rate: 0.15, efficiency_pct: 0.88 }).error, "percent not fraction");
});
