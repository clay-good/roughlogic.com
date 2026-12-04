// Motor pole identification (inverse of Ns = 120 f / P): value-pin (calc-motor.js).
//
// computeMotorPoleIdentification: pole-pairs = floor(60 f / rpm), poles = 2 x pole-pairs, Ns = 120 f /
//   poles, slip = (Ns - rpm)/Ns. Only the generic sweeps drove it. Values authored from the relation, not
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorPoleIdentification as compute } from "../../calc-motor.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1750 rpm, 60 Hz -> 4-pole", () => {
  const r = compute({ rated_rpm: 1750, line_freq_hz: 60 });
  assert.equal(r.poles, 4, "4-pole machine");
  assert.ok(near(r.sync_rpm, 1800), "Ns 1800 rpm");
  assert.ok(near(r.slip_pct, (1800 - 1750) / 1800 * 100), "2.78% slip");
});

test("1150 rpm -> 6-pole, 3450 rpm -> 2-pole", () => {
  assert.equal(compute({ rated_rpm: 1150, line_freq_hz: 60 }).poles, 6, "6-pole");
  assert.equal(compute({ rated_rpm: 3450, line_freq_hz: 60 }).poles, 2, "2-pole");
});

test("Guards: non-positive rpm, frequency", () => {
  assert.ok(compute({ rated_rpm: 0, line_freq_hz: 60 }).error, "rpm positive");
  assert.ok(compute({ rated_rpm: 1750, line_freq_hz: 0 }).error, "frequency positive");
});
