// VFD reflected-wave cable-length limit (NEMA MG-1 Part 31): value-pin (calc-motor.js).
//
// computeVfdReflectedWave: cable velocity = 0.01 x vel% x 984 ft/us; L_crit = rise x vel / 2; V_bus =
//   sqrt(2) V_LL; past L_crit V_peak = 2 V_bus; inverter-duty limit 3.1 V_LL (<=600 V). Only the generic
//   sweeps drove it. Values authored from MG-1 Part 31, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVfdReflectedWave as compute } from "../../calc-motor.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.1 us rise, 50% velocity, 480 V, 100 ft run", () => {
  const r = compute({ rise_time_us: 0.1, velocity_pct: 50, system_voltage_v: 480, run_length_ft: 100 });
  assert.ok(near(r.cable_velocity_ft_us, 0.01 * 50 * 984), "492 ft/us");
  assert.ok(near(r.l_crit_ft, 0.1 * 492 / 2), "24.6 ft critical length");
  assert.ok(near(r.v_bus_v, Math.SQRT2 * 480), "bus 679 V");
  assert.ok(near(r.v_peak_v, 2 * Math.SQRT2 * 480), "peak doubles to 1358 V past L_crit");
  assert.ok(near(r.limit_invduty_v, 3.1 * 480), "inverter-duty 1488 V (<=600 V)");
  assert.equal(r.exceeds_genpurpose, true, "over the ~1000 V general-purpose limit");
});

test("Above 600 V the inverter-duty factor drops to 2.04", () => {
  const r = compute({ rise_time_us: 0.1, velocity_pct: 50, system_voltage_v: 4160, run_length_ft: 100 });
  assert.ok(near(r.limit_invduty_v, 2.04 * 4160), "2.04 x V_LL above 600 V");
});

test("Guards: non-positive rise, velocity over 100%", () => {
  assert.ok(compute({ rise_time_us: 0, velocity_pct: 50, system_voltage_v: 480, run_length_ft: 100 }).error, "rise positive");
  assert.ok(compute({ rise_time_us: 0.1, velocity_pct: 150, system_voltage_v: 480, run_length_ft: 100 }).error, "velocity <= 100%");
});
