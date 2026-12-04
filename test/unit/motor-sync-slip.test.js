// Motor synchronous speed and slip (Ns = 120 f / P): value-pin (calc-motor.js).
//
// computeMotorSyncSlip: Ns = 120 f / poles; slip = (Ns - rpm)/Ns; rotor freq = slip x f. Only the generic
//   sweeps drove it. Values authored from the AC-machine relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorSyncSlip as compute } from "../../calc-motor.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4-pole, 60 Hz, 1750 rpm nameplate", () => {
  const r = compute({ line_freq_hz: 60, poles: 4, rated_rpm: 1750 });
  assert.ok(near(r.sync_rpm, 1800), "synchronous 1800 rpm");
  assert.ok(near(r.slip, (1800 - 1750) / 1800), "slip 0.0278");
  assert.ok(near(r.slip_pct, 2.7777777777777777), "2.78%");
  assert.ok(near(r.rotor_freq_hz, (1800 - 1750) / 1800 * 60), "rotor 1.67 Hz");
});

test("Guards: odd poles, rpm above synchronous", () => {
  assert.ok(compute({ line_freq_hz: 60, poles: 3, rated_rpm: 1750 }).error, "even poles only");
  assert.ok(compute({ line_freq_hz: 60, poles: 4, rated_rpm: 1900 }).error, "runs below synchronous");
});
