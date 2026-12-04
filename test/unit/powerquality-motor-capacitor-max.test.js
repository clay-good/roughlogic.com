// Motor-terminal capacitor maximum: value-pin (calc-powerquality.js).
//
// computeMotorCapacitorMax: NEMA MG-1 / IEEE 18. A capacitor switched with a motor must not exceed the
//   motor's magnetizing (no-load) kVAR = sqrt(3) x V_LL x I_noload / 1000; the maximum terminal capacitor
//   is the safety factor (default 0.90) times that. Expected values authored from that relation, not read
//   from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorCapacitorMax as compute } from "../../calc-powerquality.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("480 V, 8 A no-load, 0.90 safety factor", () => {
  const r = compute({ v_ll: 480, i_noload_a: 8, safety_factor: 0.90 });
  const mag = Math.sqrt(3) * 480 * 8 / 1000;
  assert.ok(near(r.magnetizing_kvar, mag), "sqrt(3) V I / 1000 ~ 6.65 kVAR");
  assert.ok(near(r.max_capacitor_kvar, 0.90 * mag), "0.90 x magnetizing ~ 5.99 kVAR");
});

test("a safety factor entered as a percent (above 1) is rejected", () => {
  assert.ok(compute({ v_ll: 480, i_noload_a: 8, safety_factor: 90 }).error);
});
