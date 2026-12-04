// Pulse-output flowmeter rate: value-pin (calc-instrumentation.js).
//
// computePulseFlowmeterRate: a meter emits K pulses per gallon, so rate = frequency x 60 / K (gpm);
//   gph = gpm x 60. Authored from the K-factor definition, not the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePulseFlowmeterRate as compute } from "../../calc-instrumentation.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 pulse/gal meter at 100 Hz: 30 gpm", () => {
  const r = compute({ frequency_hz: 100, k_factor_pulses_per_gal: 200 });
  assert.ok(near(r.flow_gpm, 100 * 60 / 200), "30 gpm");
  assert.ok(near(r.flow_gph, 30 * 60), "1800 gph");
});

test("A coarser 100 pulse/gal meter at the same 100 Hz reads double", () => {
  const r = compute({ frequency_hz: 100, k_factor_pulses_per_gal: 100 });
  assert.ok(near(r.flow_gpm, 60), "each pulse worth twice the volume -> 60 gpm");
});

test("Guards: negative frequency, nonpositive K-factor", () => {
  assert.ok(compute({ frequency_hz: -1, k_factor_pulses_per_gal: 200 }).error, "Hz >= 0");
  assert.ok(compute({ frequency_hz: 100, k_factor_pulses_per_gal: 0 }).error, "K > 0");
});
