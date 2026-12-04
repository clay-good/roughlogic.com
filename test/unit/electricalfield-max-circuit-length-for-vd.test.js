// Max circuit length for a voltage-drop target: value-pin (calc-electricalfield.js).
//
// computeMaxCircuitLengthForVd: VD_target = pct * V; L = VD_target * cmil / (factor * K * I), factor 2 for
//   single-phase, sqrt(3) for three-phase. Only the generic sweeps drove it. Values authored from the
//   voltage-drop relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMaxCircuitLengthForVd as compute } from "../../calc-electricalfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("#12 Cu (6530 cmil), 20 A, 120 V 1ph, 3% -> ~45.6 ft one-way", () => {
  const r = compute({ source_voltage_v: 120, target_vd_pct: 3, current_a: 20, conductor_cmil: 6530, k_constant: 12.9, phases: 1 });
  assert.ok(near(r.vd_target_volts, 0.03 * 120), "VD target = 3.6 V");
  assert.ok(near(r.max_length_ft, 3.6 * 6530 / (2 * 12.9 * 20)), "L = VD cmil / (2 K I)");
});

test("Three-phase uses the sqrt(3) factor (longer at the same wire)", () => {
  const r = compute({ source_voltage_v: 208, target_vd_pct: 3, current_a: 20, conductor_cmil: 6530, k_constant: 12.9, phases: 3 });
  assert.ok(near(r.max_length_ft, 0.03 * 208 * 6530 / (Math.sqrt(3) * 12.9 * 20)), "~91 ft");
});

test("Doubling the current halves the length", () => {
  const a = compute({ source_voltage_v: 120, target_vd_pct: 3, current_a: 20, conductor_cmil: 6530, k_constant: 12.9, phases: 1 });
  const b = compute({ source_voltage_v: 120, target_vd_pct: 3, current_a: 40, conductor_cmil: 6530, k_constant: 12.9, phases: 1 });
  assert.ok(near(b.max_length_ft, a.max_length_ft / 2));
});

test("Guards: non-positive current/cmil, bad phases", () => {
  assert.ok(compute({ source_voltage_v: 120, target_vd_pct: 3, current_a: 0, conductor_cmil: 6530 }).error, "zero current");
  assert.ok(compute({ source_voltage_v: 120, target_vd_pct: 3, current_a: 20, conductor_cmil: 6530, phases: 2 }).error, "bad phases");
});
