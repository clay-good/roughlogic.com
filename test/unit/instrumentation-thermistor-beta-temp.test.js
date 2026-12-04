// NTC thermistor beta (B-parameter) equation: value-pin (calc-instrumentation.js).
//
// computeThermistorBetaTemp: 1/T = 1/T0 + (1/B) ln(R/R0), temperatures in kelvin. The expected values
//   are recomputed from the B-parameter equation here, not read from the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThermistorBetaTemp as compute } from "../../calc-instrumentation.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const betaC = (R, R0, B, refC) => 1 / (1 / (refC + 273.15) + (1 / B) * Math.log(R / R0)) - 273.15;

test("10 kohm/3950 K sensor reads exactly 25 C at its 10 kohm reference", () => {
  const r = compute({ resistance_ohms: 10000, r0_ohms: 10000, beta_k: 3950, ref_temp_c: 25 });
  assert.ok(near(r.temperature_c, 25), "ln(1) = 0 -> T0 = 25 C");
  assert.ok(near(r.temperature_f, 77), "25 C = 77 F");
});

test("NTC: resistance falls as temperature rises (5 kohm is hotter, 20 kohm cooler)", () => {
  const hot = compute({ resistance_ohms: 5000, r0_ohms: 10000, beta_k: 3950, ref_temp_c: 25 });
  const cold = compute({ resistance_ohms: 20000, r0_ohms: 10000, beta_k: 3950, ref_temp_c: 25 });
  assert.ok(near(hot.temperature_c, betaC(5000, 10000, 3950, 25)), "~41.46 C");
  assert.ok(near(cold.temperature_c, betaC(20000, 10000, 3950, 25)), "~10.18 C");
  assert.ok(hot.temperature_c > 25 && cold.temperature_c < 25, "negative coefficient");
});

test("Guards: nonpositive resistance, nonpositive beta", () => {
  assert.ok(compute({ resistance_ohms: 0, r0_ohms: 10000, beta_k: 3950 }).error, "R > 0");
  assert.ok(compute({ resistance_ohms: 10000, r0_ohms: 10000, beta_k: 0 }).error, "B > 0");
});
