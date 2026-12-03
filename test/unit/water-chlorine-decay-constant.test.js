// Chlorine decay-rate constant: value-pin (calc-water.js).
//
// computeChlorineDecayConstant: first-order decay C(t) = C0 x exp(-k t) solved for the rate, so
//   k = ln(C0 / C) / t, and the half-life = ln(2) / k; a rate over 0.5 1/hr is warned. Only the
//   generic sweeps drove it. The log-ratio rate and the half-life are authored here from the
//   first-order model, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChlorineDecayConstant } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.0 -> 0.7358 mg/L over 10 hr -> k ~0.1 1/hr, half-life ~6.93 hr", () => {
  const r = computeChlorineDecayConstant({ initial_mg_l: 2.0, residual_mg_l: 0.7358, time_hr: 10 });
  assert.ok(near(r.decay_k_per_hr, Math.log(2.0 / 0.7358) / 10), "ln(C0/C)/t");
  assert.ok(near(r.decay_k_per_hr, 0.1, 1e-4), "~0.100 1/hr");
  assert.ok(near(r.half_life_hr, Math.log(2) / r.decay_k_per_hr), "ln(2)/k");
  assert.equal(r.warnings.length, 0, "0.1 1/hr is in the typical range");
});

test("A fast decay (k over 0.5) is warned", () => {
  const r = computeChlorineDecayConstant({ initial_mg_l: 10, residual_mg_l: 1, time_hr: 1 });
  assert.ok(near(r.decay_k_per_hr, Math.log(10)), "ln(10)/1 = 2.303");
  assert.ok(r.warnings.length >= 1, "over 0.5 1/hr warned");
});

test("Guards: non-positive C0/C/t, residual at or above initial", () => {
  assert.ok(computeChlorineDecayConstant({ initial_mg_l: 0, residual_mg_l: 0.5, time_hr: 10 }).error, "zero initial refused");
  assert.ok(computeChlorineDecayConstant({ initial_mg_l: 2, residual_mg_l: 0.5, time_hr: 0 }).error, "zero time refused");
  assert.ok(computeChlorineDecayConstant({ initial_mg_l: 2, residual_mg_l: 2, time_hr: 10 }).error, "residual not below initial refused");
});
