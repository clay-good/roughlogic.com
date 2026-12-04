// Resistance-welder branch circuit (NEC 630.31/630.32): value-pin (calc-electricalfield.js).
//
// computeWelderResistanceCircuitConductor: conductor = primary * Table 630.31(A)(2) multiplier (0.71 at
//   50%, 0.22 floor at <=5%); OCPD max = 300% of primary. Only the generic sweeps drove it. Values
//   authored from NEC 630.31/630.32, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWelderResistanceCircuitConductor as compute } from "../../calc-electricalfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 A primary at 50% duty: 0.71 multiplier -> 71 A conductor, 300 A OCPD max", () => {
  const r = compute({ primary_current_a: 100, duty_pct: 50 });
  assert.equal(r.duty_multiplier, 0.71, "Table 630.31(A)(2) printed value");
  assert.ok(near(r.conductor_current_a, 100 * 0.71), "71 A");
  assert.ok(near(r.ocpd_max_a, 3.0 * 100), "300% of primary");
});

test("Below 5% duty the multiplier holds at the 0.22 floor", () => {
  const r = compute({ primary_current_a: 100, duty_pct: 3 });
  assert.equal(r.duty_multiplier, 0.22);
});

test("Between listed rows the sqrt(duty) is used", () => {
  const r = compute({ primary_current_a: 100, duty_pct: 60 });
  assert.ok(near(r.duty_multiplier, Math.sqrt(0.60)), "sqrt between rows");
});

test("Guards: non-positive primary, duty out of (0,100]", () => {
  assert.ok(compute({ primary_current_a: 0, duty_pct: 50 }).error, "zero primary");
  assert.ok(compute({ primary_current_a: 100, duty_pct: 120 }).error, "duty > 100");
});
