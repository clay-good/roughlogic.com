// Fire-alarm NAC end-of-line voltage drop: value-pin (calc-lowvoltage.js).
//
// computeFireAlarmNacVoltageDrop: usable output = panel listed minimum NAC output, else 0.85 x
//   nominal; Class B loop resistance = 2 x length x (ohm/1000 ft)/1000 (out-and-back); V_EOL =
//   available - I x loop_R; pass when V_EOL >= device minimum. Only the generic sweeps drove it.
//   Values authored from the NAC voltage-drop relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFireAlarmNacVoltageDrop as compute } from "../../calc-lowvoltage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 V, 0.8 A, 250 ft of #14 (3.14 ohm/1000 ft), 16 V device, 85% convention", () => {
  const r = compute({ nominal_voltage_v: 24, total_current_a: 0.8, run_length_ft: 250, resistance_per_1000ft: 3.14, device_min_v: 16, panel_min_output_v: 0 });
  assert.ok(near(r.available_voltage_v, 0.85 * 24), "20.4 V (85% of nominal)");
  assert.ok(near(r.voltage_drop_v, 0.8 * (2 * 250 * 3.14 / 1000)), "1.256 V over the out-and-back loop");
  assert.ok(near(r.eol_voltage_v, 20.4 - 0.8 * (2 * 250 * 3.14 / 1000)), "19.144 V at the last device");
  assert.ok(near(r.margin_v, r.eol_voltage_v - 16), "3.144 V margin");
  assert.equal(r.verdict, "PASS");
});

test("A listed panel minimum overrides the 85% convention", () => {
  const r = compute({ nominal_voltage_v: 24, total_current_a: 0.8, run_length_ft: 250, resistance_per_1000ft: 3.14, device_min_v: 16, panel_min_output_v: 20.4 });
  assert.ok(near(r.available_voltage_v, 20.4), "uses the listed 20.4 V output");
});

test("Guards: non-positive current, run length", () => {
  assert.ok(compute({ nominal_voltage_v: 24, total_current_a: 0, run_length_ft: 250, resistance_per_1000ft: 3.14, device_min_v: 16 }).error, "current positive");
  assert.ok(compute({ nominal_voltage_v: 24, total_current_a: 0.8, run_length_ft: 0, resistance_per_1000ft: 3.14, device_min_v: 16 }).error, "run length positive");
});
