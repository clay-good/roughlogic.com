// ACI 318-19 modulus of rupture: value-pin (calc-concrete.js).
//
// computeConcreteModulusOfRupture is ACI 318-19 19.2.3.1: the cracking stress
// fr = 7.5 * lambda * sqrt(f'c) psi, with lambda = 1.0 normalweight and 0.75
// all-lightweight (19.2.4). Only the generic bounds sweeps drove it; no test
// pinned the values. The 7.5 coefficient is the ACI 19.2.3.1 equation, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteModulusOfRupture } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("fr = 7.5 * lambda * sqrt(f'c), normalweight", () => {
  const r = computeConcreteModulusOfRupture({ fc_psi: 4000, lambda: 1.0 });
  assert.ok(near(r.fr_psi, 7.5 * 1.0 * Math.sqrt(4000)), "fr formula");
  assert.ok(Math.abs(r.fr_psi - 474.34) < 0.1, `~474 psi at f'c=4000, got ${r.fr_psi}`);
  assert.ok(near(r.fr_fraction, r.fr_psi / 4000), "fraction of f'c");
  assert.equal(r.out_of_band, false, "lambda 1.0 is in band");
});

test("All-lightweight lambda = 0.75 cuts fr to 75% of normalweight", () => {
  const nw = computeConcreteModulusOfRupture({ fc_psi: 4000, lambda: 1.0 });
  const lw = computeConcreteModulusOfRupture({ fc_psi: 4000, lambda: 0.75 });
  assert.ok(near(lw.fr_psi, 0.75 * nw.fr_psi), "lambda scales fr linearly");
  assert.ok(Math.abs(lw.fr_psi - 355.76) < 0.1, `~356 psi all-lightweight, got ${lw.fr_psi}`);
  assert.equal(lw.out_of_band, false, "0.75 is the band floor");
});

test("fr scales with the square root of f'c", () => {
  const b = computeConcreteModulusOfRupture({ fc_psi: 4000, lambda: 1.0 });
  const q = computeConcreteModulusOfRupture({ fc_psi: 16000, lambda: 1.0 });
  assert.ok(near(q.fr_psi, 2 * b.fr_psi), "4x f'c -> 2x fr");
});

test("Lambda below the 0.75 band floor is flagged but still computed", () => {
  const r = computeConcreteModulusOfRupture({ fc_psi: 4000, lambda: 0.5 });
  assert.equal(r.out_of_band, true, "lambda < 0.75 is out of band");
  assert.ok(near(r.fr_psi, 7.5 * 0.5 * Math.sqrt(4000)), "still the formula");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteModulusOfRupture({ fc_psi: 0, lambda: 1.0 }).error, "f'c <= 0");
  assert.ok(computeConcreteModulusOfRupture({ fc_psi: 4000, lambda: 0 }).error, "lambda <= 0");
  assert.ok(computeConcreteModulusOfRupture({ fc_psi: 4000, lambda: 1.5 }).error, "lambda > 1.0");
});
