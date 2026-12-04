// DC current-measuring shunt sizing: value-pin (calc-solarfield.js).
//
// computeDcShuntSizing: a shunt is a precision resistor rated as a mV drop at a rated current, so
//   R = rated mV / 1000 / rated A; measured current = rated A x (measured mV / rated mV); full-rated
//   dissipation = rated A x rated V. Authored from Ohm's law and the shunt rating convention, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDcShuntSizing as compute } from "../../calc-solarfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 50 mV / 100 A shunt reading 25 mV", () => {
  const r = compute({ rated_current_a: 100, rated_millivolt: 50, measured_millivolt: 25 });
  assert.ok(near(r.shunt_resistance_ohm, 0.0005), "0.05 V / 100 A = 0.5 milliohm");
  assert.ok(near(r.measured_current_a, 50), "100 * 25/50");
  assert.ok(near(r.power_dissipation_w, 5), "100 A * 0.05 V at full rating");
});

test("full-scale reading returns the rated current", () => {
  const r = compute({ rated_current_a: 200, rated_millivolt: 75, measured_millivolt: 75 });
  assert.ok(near(r.measured_current_a, 200), "75/75 = full scale");
  assert.ok(near(r.shunt_resistance_ohm, 0.075 / 200), "0.075 V / 200 A");
});
