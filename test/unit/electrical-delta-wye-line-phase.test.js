// Delta/wye line-phase relations: value-pin (calc-electrical.js).
//
// computeDeltaWyeLinePhase: wye V_line = root3 x V_phase, I_line = I_phase; delta V_line = V_phase,
//   I_line = root3 x I_phase; S = root3 x V_line x I_line, P = S x PF. Authored from the three-phase
//   relations, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDeltaWyeLinePhase as compute } from "../../calc-electrical.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const root3 = Math.sqrt(3);

test("Wye 480 V line, 100 A, PF 0.9", () => {
  const r = compute({ configuration: "wye", line_voltage_v: 480, line_current_a: 100, power_factor: 0.9 });
  assert.ok(near(r.phase_voltage_v, 480 / root3), "277.13 V phase");
  assert.ok(near(r.phase_current_a, 100), "I_phase = I_line in wye");
  assert.ok(near(r.power_va, root3 * 480 * 100), "83,138 VA");
  assert.ok(near(r.power_w, root3 * 480 * 100 * 0.9), "74,825 W");
});

test("Delta 480 V line: phase voltage equals line, phase current is I_line/root3", () => {
  const r = compute({ configuration: "delta", line_voltage_v: 480, line_current_a: 100, power_factor: 1 });
  assert.ok(near(r.phase_voltage_v, 480), "V_phase = V_line in delta");
  assert.ok(near(r.phase_current_a, 100 / root3), "57.74 A phase");
});

test("Guards: bad configuration, power factor out of [0,1]", () => {
  assert.ok(compute({ configuration: "zigzag", line_voltage_v: 480, line_current_a: 100 }).error, "wye/delta");
  assert.ok(compute({ configuration: "wye", line_voltage_v: 480, line_current_a: 100, power_factor: 1.2 }).error, "PF in [0,1]");
});
