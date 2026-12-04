// PV inverter AC output circuit (NEC 690.8(B)/705.60): value-pin (calc-electricalfield.js).
//
// computePvAcOutputCircuit: continuous current = P/(V * factor), factor 1 single-phase / sqrt(3) three-
//   phase; min ampacity = 1.25 * continuous; OCPD = next standard size (240.6). Only the generic sweeps
//   drove it. Values authored from the 125% continuous-source rule, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePvAcOutputCircuit as compute } from "../../calc-electricalfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("9.6 kW at 240 V single-phase: 40 A continuous, 50 A min ampacity, 50 A OCPD", () => {
  const r = compute({ ac_power_w: 9600, ac_voltage_v: 240, phases: 1 });
  assert.ok(near(r.continuous_current_a, 9600 / 240), "P / V = 40 A");
  assert.ok(near(r.min_conductor_ampacity_a, 1.25 * 40), "125% = 50 A");
  assert.equal(r.ocpd_a, 50, "next standard OCPD (240.6)");
});

test("Three-phase divides by sqrt(3) as well", () => {
  const r = compute({ ac_power_w: 9600, ac_voltage_v: 208, phases: 3 });
  assert.ok(near(r.continuous_current_a, 9600 / (208 * Math.sqrt(3))), "~26.6 A");
});

test("Guards: non-positive power/voltage, bad phases", () => {
  assert.ok(compute({ ac_power_w: 0, ac_voltage_v: 240, phases: 1 }).error, "zero power");
  assert.ok(compute({ ac_power_w: 9600, ac_voltage_v: 0, phases: 1 }).error, "zero voltage");
  assert.ok(compute({ ac_power_w: 9600, ac_voltage_v: 240, phases: 2 }).error, "bad phases");
});
