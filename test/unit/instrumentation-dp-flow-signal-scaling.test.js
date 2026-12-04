// DP-flow 4-20 mA square-root scaling: value-pin (calc-instrumentation.js).
//
// computeDpFlowSignalScaling: a DP transmitter outputs pressure linearly, but flow is the square root
//   of the signal fraction: flow% = sqrt((mA - 4)/16) x 100; value = flow_low + flow%/100 x span. A
//   low-flow cutoff forces the reading to zero near 4 mA. Authored from the square-root relation and
//   NAMUR NE43, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDpFlowSignalScaling as compute } from "../../calc-instrumentation.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12 mA (50% signal) is 70.7% of flow, not 50%", () => {
  const r = compute({ signal_ma: 12, flow_low: 0, flow_high: 100 });
  assert.ok(near(r.linear_percent, 50), "(12-4)/16 = 50% of span");
  assert.ok(near(r.flow_percent, Math.sqrt(0.5) * 100), "sqrt(0.5) = 70.71% flow");
  assert.ok(near(r.flow_value, Math.sqrt(0.5) * 100), "0 + 70.71% x 100");
  assert.match(r.status, /in range/);
});

test("8 mA (25% signal) is exactly 50% flow", () => {
  const r = compute({ signal_ma: 8, flow_low: 0, flow_high: 100 });
  assert.ok(near(r.flow_percent, 50), "sqrt(0.25) = 50%");
});

test("Low-flow cutoff forces a near-zero reading to 0; NE43 fault below 3.6 mA", () => {
  const r = compute({ signal_ma: 5, flow_low: 0, flow_high: 100, low_flow_cutoff_pct: 30 });
  assert.ok(near(r.flow_percent, 0), "sqrt(0.0625)=25% < 30% cutoff -> 0");
  assert.match(r.status, /below low-flow cutoff/);
  assert.match(compute({ signal_ma: 3.5 }).status, /fault-low/);
});
