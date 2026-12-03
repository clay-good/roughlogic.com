// Spore-trap air-sample run time (ASTM D7391): value-pin (calc-restoration.js).
//
// computeAirSampleVolume: run_time_min = target_volume / calibrated_flow; run_time_sec = x60;
//   total_volume = target_volume x cassette_count; total_time = run_time x count.
// Only the generic sweeps drove it. The volume/flow run time, the x60 sec, and the per-event
// totals are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAirSampleVolume } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("15 L/min pump, 75 L target, 3 cassettes -> 5 min each, 225 L, 15 min total", () => {
  const r = computeAirSampleVolume({ flow_rate_lpm: 15, target_volume_L: 75, sample_count: 3 });
  assert.ok(near(r.run_time_min, 75 / 15), "run time = target volume / flow");
  assert.equal(r.run_time_min, 5);
  assert.equal(r.run_time_sec, 300, "seconds = minutes x 60");
  assert.equal(r.total_volume_L, 75 * 3, "total volume = per-cassette x count");
  assert.equal(r.total_volume_L, 225);
  assert.equal(r.total_time_min, 15, "total pump time = run time x count");
});

test("A slower calibrated flow needs proportionally more run time", () => {
  const fast = computeAirSampleVolume({ flow_rate_lpm: 15, target_volume_L: 75 });
  const slow = computeAirSampleVolume({ flow_rate_lpm: 5, target_volume_L: 75 });
  assert.ok(near(slow.run_time_min / fast.run_time_min, 3), "one-third the flow, three times the run time");
});

test("Guards: non-positive flow or volume, and a sample count below 1", () => {
  assert.ok(computeAirSampleVolume({ flow_rate_lpm: 0, target_volume_L: 75, sample_count: 1 }).error, "zero flow refused");
  assert.ok(computeAirSampleVolume({ flow_rate_lpm: 15, target_volume_L: 0, sample_count: 1 }).error, "zero volume refused");
  assert.ok(computeAirSampleVolume({ flow_rate_lpm: 15, target_volume_L: 75, sample_count: 0 }).error, "zero cassettes refused");
});
