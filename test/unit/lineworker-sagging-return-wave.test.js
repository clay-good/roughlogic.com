// Sagging by return wave (stopwatch): value-pin (calc-lineworker.js).
//
// computeSaggingReturnWave: RUS 1726C-115. S = (g/32)(t/N)^2 = 1.00543.. (t/N)^2 with S in feet,
//   t elapsed seconds, N return waves; inverted t = N sqrt(S / 1.00543..). The span length cancels.
//   Because it is squared, error over more waves is smaller. Only the generic sweeps drove it.
//   Values authored from the wave relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSaggingReturnWave as compute } from "../../calc-lineworker.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const K = 32.174 / 32; // g in ft/s^2 over 32, ~1.00543 ft per return

test("12 ft target sag over 3 return waves", () => {
  const r = compute({ return_waves: 3, target_sag_ft: 12, stopwatch_error_seconds: 0.2 });
  assert.ok(near(r.target_time_seconds, 3 * Math.sqrt(12 / K)), "10.36 s");
  assert.ok(near(r.period_per_wave_seconds, 3 * Math.sqrt(12 / K) / 3), "3.45 s per wave");
});

test("Reading a sag from an elapsed time uses S = K (t/N)^2", () => {
  const r = compute({ elapsed_seconds: 10.364165470644656, return_waves: 3 });
  assert.ok(near(r.sag_from_timing_ft, K * (10.364165470644656 / 3) ** 2), "12 ft back out");
});

test("Squared relation: the same stopwatch error is larger on one wave than on three", () => {
  const r = compute({ return_waves: 3, target_sag_ft: 12, stopwatch_error_seconds: 0.2 });
  assert.ok(r.single_wave_sag_error_ft > r.sag_error_ft, "one wave is worse");
  assert.ok(r.error_advantage > 3 && r.error_advantage < 3.1, "~3x worse for the identical stopwatch");
});

test("Guards: zero waves, nothing to solve", () => {
  assert.ok(compute({ return_waves: 0, target_sag_ft: 12 }).error, "at least one wave");
  assert.ok(compute({ return_waves: 3, target_sag_ft: 0, elapsed_seconds: 0 }).error, "need a time or a sag");
});
