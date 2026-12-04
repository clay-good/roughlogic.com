// Hydronic buffer tank sizing: value-pin (calc-hvacsystems.js).
//
// computeHydronicBufferTank: volume = t(qMin - qLoad)/(500 dt), worst case at ~zero load; no buffer when
//   load meets the source minimum. Only the generic sweeps drove it. Values authored from the anti-short-
//   cycle energy balance, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydronicBufferTank as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 min, 40k min output, 10k load, 20 dF -> 30 gal", () => {
  const r = compute({ min_on_time_min: 10, source_min_btu: 40000, zone_min_load_btu: 10000, delta_t_f: 20 });
  assert.ok(near(r.buffer_volume_gal, 10 * (40000 - 10000) / (500 * 20)), "t(qMin-qLoad)/(500 dt) = 30");
});

test("Zero load is the worst case (largest tank)", () => {
  const a = compute({ min_on_time_min: 10, source_min_btu: 40000, zone_min_load_btu: 0, delta_t_f: 20 });
  const b = compute({ min_on_time_min: 10, source_min_btu: 40000, zone_min_load_btu: 20000, delta_t_f: 20 });
  assert.ok(a.buffer_volume_gal > b.buffer_volume_gal, "lower load -> larger tank");
});

test("Load at or above the source minimum needs no buffer", () => {
  const r = compute({ min_on_time_min: 10, source_min_btu: 40000, zone_min_load_btu: 40000, delta_t_f: 20 });
  assert.equal(r.no_buffer, true);
});

test("Guards: non-positive on-time, output, or delta-T", () => {
  assert.ok(compute({ min_on_time_min: 0, source_min_btu: 40000, delta_t_f: 20 }).error, "zero on-time");
  assert.ok(compute({ min_on_time_min: 10, source_min_btu: 40000, delta_t_f: 0 }).error, "zero dt");
});
