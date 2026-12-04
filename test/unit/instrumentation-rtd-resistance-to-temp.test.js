// Platinum RTD resistance-to-temperature: value-pin (calc-instrumentation.js).
//
// computeRtdResistanceToTemp: IEC 60751 Callendar-Van Dusen R = R0(1 + A T + B T^2), A = 3.9083e-3,
//   B = -5.775e-7, inverted for T >= 0 C by the quadratic root. The coefficients ARE the published
//   standard; the expected temperatures are recomputed from them here, not read from the code. Only
//   the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRtdResistanceToTemp as compute } from "../../calc-instrumentation.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const A = 3.9083e-3, B = -5.775e-7;
const cvdInverse = (R, R0) => (-A + Math.sqrt(A * A - 4 * B * (1 - R / R0))) / (2 * B);

test("Pt100 at 119.397 ohms is 50 C by the IEC 60751 quadratic", () => {
  const r = compute({ resistance_ohms: 119.397, r0_ohms: 100 });
  assert.ok(near(r.temperature_c, cvdInverse(119.397, 100)), "~50.0 C");
  assert.ok(Math.abs(r.temperature_c - 50) < 0.01, "within 0.01 C of 50");
  assert.ok(near(r.temperature_f, cvdInverse(119.397, 100) * 9 / 5 + 32), "F conversion");
});

test("Exactly R0 is the ice point, 0 C; a Pt1000 uses the same curve scaled x10", () => {
  assert.ok(Math.abs(compute({ resistance_ohms: 100, r0_ohms: 100 }).temperature_c) < 1e-6, "100 ohm -> 0 C");
  assert.ok(Math.abs(compute({ resistance_ohms: 1000, r0_ohms: 1000 }).temperature_c) < 1e-6, "1000 ohm Pt1000 -> 0 C");
});

test("Guards: nonpositive resistance, resistance beyond the IEC 60751 range", () => {
  assert.ok(compute({ resistance_ohms: 0, r0_ohms: 100 }).error, "R > 0");
  assert.ok(compute({ resistance_ohms: 500, r0_ohms: 100 }).error, "500 ohm Pt100 is past 850 C");
});
