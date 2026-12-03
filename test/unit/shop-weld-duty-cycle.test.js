// Welder duty cycle at a different amperage (inverse-square I^2 heating): value-pin.
//
// computeWeldDutyCycle is the NEMA EW-1 convention:
//   DC2 = DC1 x (A1 / A2)^2, capped at 100%   (over a 10-minute window)
//   minutes on = DC2/100 x 10
//   max continuous (100%) amperage A100 = A1 x sqrt(DC1/100)
// Only the generic sweeps drove it. The inverse-square law, the 10-min window, and the
// A100 relation are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWeldDutyCycle } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("250 A @ 60%, run at 300 A -> 60 x (250/300)^2 = 41.67%", () => {
  const r = computeWeldDutyCycle({ rated_amps: 250, rated_duty_pct: 60, target_amps: 300 });
  assert.ok(near(r.duty_at_target_pct, 60 * (250 / 300) ** 2), "DC2 = DC1 (A1/A2)^2");
  assert.ok(near(r.duty_at_target_pct, 41.66666666666667));
  assert.equal(r.capped, false);
  assert.ok(near(r.minutes_on, (41.66666666666667 / 100) * 10), "minutes on = DC2/100 x 10");
  assert.ok(near(r.max_continuous_amps, 250 * Math.sqrt(60 / 100)), "A100 = A1 sqrt(DC1/100)");
  assert.ok(near(r.max_continuous_amps, 193.64916731037084));
});

test("Below the max-continuous amperage, duty is capped at 100%", () => {
  const r = computeWeldDutyCycle({ rated_amps: 250, rated_duty_pct: 60, target_amps: 150 });
  // 60 x (250/150)^2 = 166.7% -> capped.
  assert.equal(r.capped, true, "the raw 166.7% is clamped");
  assert.equal(r.duty_at_target_pct, 100, "capped at 100%");
  assert.equal(r.minutes_on, 10, "continuous = full 10-min window");
});

test("Halving the current roughly quadruples the allowable duty (inverse square)", () => {
  const base = computeWeldDutyCycle({ rated_amps: 250, rated_duty_pct: 20, target_amps: 250 });
  const less = computeWeldDutyCycle({ rated_amps: 250, rated_duty_pct: 20, target_amps: 125 });
  assert.ok(near(base.duty_at_target_pct, 20), "at rated amps, duty = rated 20%");
  assert.ok(near(less.duty_at_target_pct, 80), "half the current -> 4x the duty = 80%");
});

test("Guards: non-positive amps and an out-of-range rated duty are refused", () => {
  assert.ok(computeWeldDutyCycle({ rated_amps: 0, rated_duty_pct: 60, target_amps: 300 }).error, "zero rated amps refused");
  assert.ok(computeWeldDutyCycle({ rated_amps: 250, rated_duty_pct: 60, target_amps: 0 }).error, "zero target amps refused");
  assert.ok(computeWeldDutyCycle({ rated_amps: 250, rated_duty_pct: 0, target_amps: 300 }).error, "zero rated duty refused");
  assert.ok(computeWeldDutyCycle({ rated_amps: 250, rated_duty_pct: 150, target_amps: 300 }).error, "duty over 100 refused");
});
