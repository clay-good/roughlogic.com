// ACI 209R concrete strength development: value-pin (calc-construction.js).
//
// computeConcreteStrengthGain is the ACI 209R hyperbolic model: the developed
// fraction = t / (a + b t), f'c(t) = fraction * f'c(28), and the inverse age to a
// target fraction f is target_age = a f / (1 - b f) (the model asymptote is 1/b, so
// a target at or above it never occurs). Only the generic bounds sweeps drove it;
// no test pinned the values. These are the ACI 209R relations, and the target age
// is round-tripped through the forward fraction, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteStrengthGain } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { fc28: 4000, age_days: 7, a: 4.0, b: 0.85, target_pct: 75 };

test("Example: 7-day strength of a 4000 psi Type I moist-cured mix", () => {
  const r = computeConcreteStrengthGain(EX);
  assert.ok(near(r.fraction, 7 / (4 + 0.85 * 7)), "fraction = t / (a + b t)");
  assert.ok(Math.abs(r.fraction - 0.70352) < 0.0001, `fraction ~0.7035, got ${r.fraction}`);
  assert.ok(near(r.fc_t, r.fraction * 4000), "f'c(t) = fraction * f'c28");
  assert.ok(Math.abs(r.fc_t - 2814) < 1, `f'c(7) ~2814 psi, got ${r.fc_t}`);
  assert.ok(near(r.pct, r.fraction * 100), "pct = fraction * 100");
  assert.ok(near(r.target_age, (4 * 0.75) / (1 - 0.85 * 0.75)), "target age = a f / (1 - b f)");
  assert.ok(Math.abs(r.target_age - 8.276) < 0.001, `target age ~8.28 days, got ${r.target_age}`);
});

test("Round-trip: the computed target age develops exactly the target percent", () => {
  // target_age is the inverse of the fraction; feeding it forward must return f
  const r = computeConcreteStrengthGain(EX);
  const back = computeConcreteStrengthGain({ fc28: 4000, age_days: r.target_age, a: 4.0, b: 0.85, target_pct: 0 });
  assert.ok(near(back.pct, 75), "at the target age the developed fraction is exactly 75%");
});

test("The developed fraction approaches the 1/b asymptote and a target beyond it is refused", () => {
  // at a large age the fraction nears 1/0.85 = 1.176
  const old = computeConcreteStrengthGain({ fc28: 4000, age_days: 100000, a: 4.0, b: 0.85, target_pct: 0 });
  assert.ok(Math.abs(old.fraction - 1 / 0.85) < 0.001, "fraction -> 1/b at large age");
  // a 120% target exceeds the 117.6% asymptote (b f >= 1)
  assert.ok(computeConcreteStrengthGain({ ...EX, target_pct: 120 }).error, "target at or above 1/b is refused");
});

test("Strength develops monotonically and scales with f'c28", () => {
  const d3 = computeConcreteStrengthGain({ ...EX, age_days: 3, target_pct: 0 }).fraction;
  const d14 = computeConcreteStrengthGain({ ...EX, age_days: 14, target_pct: 0 }).fraction;
  assert.ok(d14 > d3, "older concrete has developed a larger fraction");
  const lo = computeConcreteStrengthGain({ ...EX, fc28: 3000, target_pct: 0 }).fc_t;
  const hi = computeConcreteStrengthGain({ ...EX, fc28: 6000, target_pct: 0 }).fc_t;
  assert.ok(near(hi, 2 * lo), "f'c(t) is linear in f'c28");
});

test("Non-positive inputs and a negative target are refused", () => {
  assert.ok(computeConcreteStrengthGain({ ...EX, fc28: 0 }).error, "zero f'c28 refused");
  assert.ok(computeConcreteStrengthGain({ ...EX, age_days: 0 }).error, "zero age refused");
  assert.ok(computeConcreteStrengthGain({ ...EX, a: 0 }).error, "zero constant a refused");
  assert.ok(computeConcreteStrengthGain({ ...EX, target_pct: -5 }).error, "negative target refused");
});
