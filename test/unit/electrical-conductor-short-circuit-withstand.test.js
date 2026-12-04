// Conductor short-circuit withstand (ICEA / Onderdonk): value-pin (calc-electrical.js).
//
// computeConductorShortCircuitWithstand: C = K log10((T2+B)/(T1+B)), copper K=0.0297 B=234; withstand
//   = area x sqrt(C/t); min size = fault x sqrt(t/C). Authored from the Onderdonk relation, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConductorShortCircuitWithstand as compute } from "../../calc-electrical.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 kcmil copper, 10 kA for 0.1 s, 75 to 250 C", () => {
  const r = compute({ area_cmil: 100000, fault_current_a: 10000, clearing_time_s: 0.1, material: "copper", t_initial_c: 75, t_final_c: 250 });
  const C = 0.0297 * Math.log10((250 + 234) / (75 + 234));
  assert.ok(near(r.C, C), "0.005788");
  assert.ok(near(r.withstand_a, 100000 * Math.sqrt(C / 0.1)), "24,059 A");
  assert.ok(near(r.min_cmil, 10000 * Math.sqrt(0.1 / C)), "41,565 cmil");
  assert.equal(r.adequate, true, "24 kA >= 10 kA");
});

test("Guards: bad material, final not above initial temperature", () => {
  assert.ok(compute({ area_cmil: 100000, fault_current_a: 10000, clearing_time_s: 0.1, material: "steel" }).error, "copper/aluminum");
  assert.ok(compute({ area_cmil: 100000, fault_current_a: 10000, clearing_time_s: 0.1, t_initial_c: 250, t_final_c: 250 }).error, "T2 > T1");
});
