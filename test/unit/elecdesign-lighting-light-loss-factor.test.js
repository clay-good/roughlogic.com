// Light-loss factor (IES): value-pin (calc-elecdesign.js).
//
// computeLightingLightLossFactor: LLF = product of the entered factors (LLD, LDD, RSDD, LBO recoverable; BF,
//   other non-recoverable and allowed up to 1.3); maintained lumens = initial x LLF. Only the generic sweeps
//   drove it. The product is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLightingLightLossFactor as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("LLD 0.85, LDD 0.92, RSDD 0.96, 10,000 initial lm -> LLF 0.7507, 7507 maintained lm", () => {
  const r = compute({ LLD: 0.85, LDD: 0.92, RSDD: 0.96, initial_lm: 10000 });
  assert.ok(near(r.LLF, 0.85 * 0.92 * 0.96), "product of the factors = 0.7507");
  assert.ok(near(r.maintained_lm, 10000 * 0.85 * 0.92 * 0.96), "initial x LLF = 7507 lm");
});

test("A high-output ballast factor above 1.0 is allowed and raises the LLF", () => {
  const r = compute({ LLD: 0.90, BF: 1.15 });
  assert.ok(near(r.LLF, 0.90 * 1.15), "BF can exceed 1 (up to 1.3)");
});

test("Guards: a recoverable factor over 1, nothing entered", () => {
  assert.ok(compute({ LLD: 1.1 }).error, "LLD over 1 refused (cap 1)");
  assert.ok(compute({ BF: 1.5 }).error, "BF over 1.3 refused");
  assert.ok(compute({}).error, "no factors entered refused");
});
