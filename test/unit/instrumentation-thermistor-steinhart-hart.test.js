// NTC thermistor Steinhart-Hart equation: value-pin (calc-instrumentation.js).
//
// computeThermistorSteinhartHart: 1/T = A + B ln(R) + C (ln R)^3, T in kelvin. The expected value is
//   recomputed from the equation with the datasheet coefficients here, not read from the code. Only
//   the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThermistorSteinhartHart as compute } from "../../calc-instrumentation.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const A = 0.001125308852122, B = 0.000234711863267, C = 0.000000085663516;
const shK = (R) => { const l = Math.log(R); return 1 / (A + B * l + C * l * l * l); };

test("10 kohm with the standard 10k/25C coefficients reads ~25 C", () => {
  const r = compute({ resistance_ohms: 10000, coeff_a: A, coeff_b: B, coeff_c: C });
  assert.ok(near(r.temperature_k, shK(10000)), "kelvin from the cubic fit");
  assert.ok(near(r.temperature_c, shK(10000) - 273.15), "~25.0 C");
  assert.ok(near(r.temperature_f, (shK(10000) - 273.15) * 9 / 5 + 32), "F conversion");
  assert.ok(Math.abs(r.temperature_c - 25) < 0.01, "within 0.01 C of 25");
});

test("Negative coefficient: higher resistance reads colder", () => {
  const cold = compute({ resistance_ohms: 30000, coeff_a: A, coeff_b: B, coeff_c: C });
  assert.ok(near(cold.temperature_c, shK(30000) - 273.15), "~2 C at 30 kohm");
  assert.ok(cold.temperature_c < 25, "R up -> T down");
});

test("Guards: nonpositive resistance, non-finite coefficient", () => {
  assert.ok(compute({ resistance_ohms: 0, coeff_a: A, coeff_b: B, coeff_c: C }).error, "R > 0");
  assert.ok(compute({ resistance_ohms: 10000, coeff_a: NaN, coeff_b: B, coeff_c: C }).error, "finite coeffs");
});
