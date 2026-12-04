// PV circuit ampacity: value-pin (calc-solar.js).
//
// computePvCircuitAmpacity follows NEC 690.8. 690.8(A)(1): maximum current = Isc x strings x 125%.
//   690.8(B)(1): minimum conductor ampacity = maximum current x 125% (the two 125% factors stack to
//   156% of Isc) before conditions-of-use. 690.9(B): the OCPD is at least that same minimum. Authored
//   from NEC 690.8/690.9, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePvCircuitAmpacity as compute } from "../../calc-solar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Isc 10 A, 2 parallel strings, 35 A OCPD", () => {
  const r = compute({ module_isc_a: 10, parallel_strings: 2, ocpd_a: 35 });
  assert.ok(near(r.max_current_a, 25), "10 x 2 x 1.25 = 25 A (690.8(A)(1))");
  assert.ok(near(r.min_ampacity_a, 31.25), "25 x 1.25 = 31.25 A (690.8(B)(1))");
  assert.ok(near(r.stacked_factor, 1.5625), "1.25 x 1.25 = 156% of Isc");
  assert.equal(r.ocpd_ok, true, "35 A >= 31.25 A");
});

test("An OCPD below the 156% minimum fails 690.9(B)", () => {
  const r = compute({ module_isc_a: 10, parallel_strings: 2, ocpd_a: 30 });
  assert.equal(r.ocpd_ok, false, "30 A < 31.25 A");
});

test("Guards: nonpositive Isc, fractional string count", () => {
  assert.ok(compute({ module_isc_a: 0, parallel_strings: 2 }).error, "Isc > 0");
  assert.ok(compute({ module_isc_a: 10, parallel_strings: 1.5 }).error, "whole strings");
});
