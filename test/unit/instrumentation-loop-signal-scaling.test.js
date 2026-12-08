// Linear 4-20 mA loop scaling: value-pin (calc-instrumentation.js).
//
// computeLoopSignalScaling: live-zero linear loop, 4 mA = 0% span, 20 mA = 100%; percent of span =
//   (mA - 4)/16 x 100; value = range_low + percent/100 x span. NAMUR NE43 flags <=3.6 / >=21 mA as
//   faults. Authored from the linear live-zero relation and NE43, not the code. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLoopSignalScaling as compute } from "../../calc-instrumentation.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12 mA on a 0-100 range reads 50%; 16 mA reads 75", () => {
  const r = compute({ signal_ma: 12, range_low: 0, range_high: 100 });
  assert.ok(near(r.percent_of_span, 50), "(12-4)/16 = 50%");
  assert.ok(near(r.engineering_value, 50), "0 + 50% x 100");
  assert.match(r.status, /in range/);
  const r2 = compute({ signal_ma: 16, range_low: 0, range_high: 100 });
  assert.ok(near(r2.percent_of_span, 75), "(16-4)/16 = 75%");
  assert.ok(near(r2.engineering_value, 75), "75 on a 0-100 range");
});

test("NE43 fault bands below 3.6 and at/above 21 mA", () => {
  assert.match(compute({ signal_ma: 3.6 }).status, /fault-low/);
  assert.match(compute({ signal_ma: 21 }).status, /fault-high/);
});

test("Guard: zero span", () => {
  assert.ok(compute({ signal_ma: 12, range_low: 50, range_high: 50 }).error, "span cannot be zero");
});

test("Guard: a negative reading (reversed meter leads) and an impossible current are refused", () => {
  assert.match(compute({ signal_ma: -12 }).error, /reversed/);
  assert.ok(compute({ signal_ma: 51 }).error, "no 4-20 mA loop carries 51 mA");
  assert.ok(!compute({ signal_ma: 0 }).error, "0 mA is an open circuit: a fault status, not an error");
  assert.match(compute({ signal_ma: 0 }).status, /fault-low/);
});
