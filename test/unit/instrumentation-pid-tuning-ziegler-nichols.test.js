// Ziegler-Nichols closed-loop PID tuning: value-pin (calc-instrumentation.js).
//
// computePidTuningZieglerNichols: from the ultimate gain Ku and period Tu, PID Kp = 0.6 Ku, Ti = 0.5 Tu,
//   Td = 0.125 Tu; PB = 100/Kp; P-only Kp = 0.5 Ku; PI Kp = 0.45 Ku, Ti = Tu/1.2. Authored from the
//   Ziegler-Nichols table, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePidTuningZieglerNichols as compute } from "../../calc-instrumentation.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Ku = 4, Tu = 2 s: the classic Z-N PID start", () => {
  const r = compute({ ultimate_gain_ku: 4, ultimate_period_tu_sec: 2 });
  assert.ok(near(r.pid_kp, 2.4), "0.6 x 4");
  assert.ok(near(r.pid_ti_sec, 1.0), "0.5 x 2");
  assert.ok(near(r.pid_td_sec, 0.25), "0.125 x 2");
  assert.ok(near(r.proportional_band_pct, 100 / 2.4), "41.67% PB");
});

test("The P-only and PI variants", () => {
  const r = compute({ ultimate_gain_ku: 4, ultimate_period_tu_sec: 2 });
  assert.ok(near(r.p_kp, 2.0), "0.5 x 4");
  assert.ok(near(r.pi_kp, 1.8), "0.45 x 4");
  assert.ok(near(r.pi_ti_sec, 2 / 1.2), "Tu/1.2");
});

test("Guards: nonpositive Ku, nonpositive Tu", () => {
  assert.ok(compute({ ultimate_gain_ku: 0, ultimate_period_tu_sec: 2 }).error, "Ku > 0");
  assert.ok(compute({ ultimate_gain_ku: 4, ultimate_period_tu_sec: 0 }).error, "Tu > 0");
});
