// Ideal transformer turns / voltage / current / impedance ratio: value-pin (calc-electricalanalysis.js).
//
// computeTransformerTurnsRatio: a = Vp/Vs = Is/Ip = sqrt(Zp/Zs), so Ip = Is/a and reflected Zp = a^2 Zs.
//   Only the generic sweeps drove it. Values authored from the ideal-transformer identities, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTransformerTurnsRatio as compute } from "../../calc-electricalanalysis.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("480 -> 120 V, 50 A secondary, 8 ohm load", () => {
  const r = compute({ primary_voltage_v: 480, secondary_voltage_v: 120, secondary_current_a: 50, load_impedance_ohm: 8 });
  assert.ok(near(r.turns_ratio, 480 / 120), "a = 4");
  assert.ok(near(r.primary_current_a, 50 / 4), "Ip = Is/a = 12.5 A");
  assert.ok(near(r.reflected_impedance_ohm, 4 * 4 * 8), "Zp = a^2 Zs = 128 ohm");
  assert.equal(r.step, "step-down");
});

test("A 1:2 ratio is a step-up and reflects the square", () => {
  const r = compute({ primary_voltage_v: 120, secondary_voltage_v: 240, secondary_current_a: 10, load_impedance_ohm: 8 });
  assert.ok(near(r.turns_ratio, 0.5));
  assert.ok(near(r.reflected_impedance_ohm, 0.25 * 8), "a^2 = 0.25");
  assert.equal(r.step, "step-up");
});

test("Guards: non-positive voltages", () => {
  assert.ok(compute({ primary_voltage_v: 0, secondary_voltage_v: 120 }).error, "zero primary");
  assert.ok(compute({ primary_voltage_v: 480, secondary_voltage_v: 0 }).error, "zero secondary");
});
