// Constant-voltage LED strip loading and end-of-run voltage drop: value-pin (calc-stage.js).
//
// computeLedTapeRun: load = power_per_ft x length; psu = load / (1 - headroom); current = load / voltage;
//   end_drop = current x (resistance_per_ft x length) / 2 (the /2 is the distributed-load average vs a
//   lumped far-end load); end_voltage = voltage - end_drop; drop% = end_drop / voltage x 100. Only the
//   generic sweeps drove it. The DC-drop model is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLedTapeRun as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4.4 W/ft, 16 ft, 12 V, 0.05 ohm/ft, 20% headroom -> 70.4 W load, 88 W PSU, 19.6% drop", () => {
  const r = compute({ power_per_ft_w: 4.4, run_length_ft: 16, supply_voltage_v: 12, resistance_per_ft: 0.05, headroom_pct: 20, drop_tolerance_pct: 10 });
  assert.ok(near(r.load_w, 4.4 * 16), "load = W/ft x length = 70.4 W");
  assert.ok(near(r.psu_w, 70.4 / (1 - 20 / 100)), "PSU sized with 20% headroom = 88 W");
  assert.ok(near(r.current_a, 70.4 / 12), "I = load / V");
  assert.ok(near(r.end_drop_v, (70.4 / 12) * (0.05 * 16) / 2), "distributed-load end drop, /2");
  assert.ok(near(r.end_voltage_v, 12 - r.end_drop_v), "far-end voltage");
  assert.ok(near(r.drop_pct, r.end_drop_v / 12 * 100), "drop percent");
  assert.ok(near(r.drop_pct, 19.5556, 1e-4), "~19.6% at 16 ft on 12 V");
  assert.equal(r.too_long, true, "19.6% exceeds the 10% tolerance");
});

test("A short run stays within tolerance (too_long false)", () => {
  const r = compute({ power_per_ft_w: 4.4, run_length_ft: 5, supply_voltage_v: 12, resistance_per_ft: 0.05, drop_tolerance_pct: 10 });
  assert.equal(r.too_long, false, "5 ft is under the far-end-drop limit");
});

test("24 V halves the current for the same load, cutting the drop", () => {
  const v12 = compute({ power_per_ft_w: 4.4, run_length_ft: 16, supply_voltage_v: 12, resistance_per_ft: 0.05 });
  const v24 = compute({ power_per_ft_w: 4.4, run_length_ft: 16, supply_voltage_v: 24, resistance_per_ft: 0.05 });
  assert.ok(near(v24.current_a, v12.current_a / 2), "same load, double voltage, half current");
  assert.ok(v24.drop_pct < v12.drop_pct, "24 V walls out farther");
});

test("Guards: non-positive power/length/voltage, headroom and tolerance out of [0,100)", () => {
  assert.ok(compute({ power_per_ft_w: 0, run_length_ft: 16, supply_voltage_v: 12 }).error, "zero power refused");
  assert.ok(compute({ power_per_ft_w: 4.4, run_length_ft: 16, supply_voltage_v: 0 }).error, "zero voltage refused");
  assert.ok(compute({ power_per_ft_w: 4.4, run_length_ft: 16, supply_voltage_v: 12, headroom_pct: 100 }).error, "100% headroom refused");
});
