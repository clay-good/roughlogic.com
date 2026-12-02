// Grease interceptor rated flow capacity: value-pin (calc-plumbing.js).
//
// computeGreaseInterceptorFlowCapacity inverts the sizing relation
// volume = peak_flow * retention * loading to peak_flow = volume /
// (retention * loading): the peak fixture flow an existing interceptor can
// serve, to compare against the connected fixtures' DFU flow (IPC / PDI G101).
// Only the generic bounds sweeps drove it; no test pinned the values. They are
// the sizing relation, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGreaseInterceptorFlowCapacity } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Peak flow = volume / (retention * loading)", () => {
  const r = computeGreaseInterceptorFlowCapacity({ interceptor_volume_gal: 1000, retention_minutes: 30, loading_factor: 1.25 });
  assert.ok(near(r.peak_flow_gpm, 1000 / (30 * 1.25)), "volume/(retention*loading)");
  // 1000 gal, 30 min, 1.25 -> ~26.7 gpm.
  assert.ok(Math.abs(r.peak_flow_gpm - 26.667) < 0.01, `~26.7 gpm, got ${r.peak_flow_gpm}`);
});

test("Flow scales with volume, inversely with retention and loading", () => {
  const b = computeGreaseInterceptorFlowCapacity({ interceptor_volume_gal: 1000, retention_minutes: 30, loading_factor: 1.25 });
  assert.ok(near(computeGreaseInterceptorFlowCapacity({ interceptor_volume_gal: 2000, retention_minutes: 30, loading_factor: 1.25 }).peak_flow_gpm, 2 * b.peak_flow_gpm), "double volume -> double flow");
  assert.ok(near(computeGreaseInterceptorFlowCapacity({ interceptor_volume_gal: 1000, retention_minutes: 60, loading_factor: 1.25 }).peak_flow_gpm, b.peak_flow_gpm / 2), "double retention -> half flow");
  assert.ok(near(computeGreaseInterceptorFlowCapacity({ interceptor_volume_gal: 1000, retention_minutes: 30, loading_factor: 2.5 }).peak_flow_gpm, b.peak_flow_gpm / 2), "double loading -> half flow");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeGreaseInterceptorFlowCapacity({ interceptor_volume_gal: 0, retention_minutes: 30, loading_factor: 1.25 }).error, "volume <= 0");
  assert.ok(computeGreaseInterceptorFlowCapacity({ interceptor_volume_gal: 1000, retention_minutes: 0, loading_factor: 1.25 }).error, "retention <= 0");
  assert.ok(computeGreaseInterceptorFlowCapacity({ interceptor_volume_gal: 1000, retention_minutes: 30, loading_factor: 0 }).error, "loading <= 0");
});
