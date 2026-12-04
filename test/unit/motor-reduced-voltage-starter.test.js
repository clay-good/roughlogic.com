// Reduced-voltage starter current and torque (NEMA ICS 2): value-pin (calc-motor.js).
//
// computeReducedVoltageStarter: autotransformer motor = tap x LRA, line = tap^2 x LRA, torque = tap^2 x
//   LRT; wye-delta = 1/3 on current and torque. Only the generic sweeps drove it. Values authored from the
//   relation (torque ~ V^2), not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeReducedVoltageStarter as compute } from "../../calc-motor.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Autotransformer, 600 A LRA, 100% LRT, 65% tap", () => {
  const r = compute({ across_line_lra_a: 600, across_line_lrt_pct: 100, starter_type: "autotransformer", tap_fraction: 0.65 });
  assert.ok(near(r.motor_current_a, 0.65 * 600), "motor sees 65% = 390 A");
  assert.ok(near(r.line_current_a, 0.65 * 0.65 * 600), "line sees tap^2 = 253.5 A");
  assert.ok(near(r.torque_pct, 0.65 * 0.65 * 100), "torque 42.25% (V^2)");
});

test("Wye-delta gives a fixed one-third of current and torque", () => {
  const r = compute({ across_line_lra_a: 600, across_line_lrt_pct: 100, starter_type: "wye-delta" });
  assert.ok(near(r.line_current_a, 0.333 * 600), "line 1/3 LRA");
  assert.ok(near(r.torque_pct, 0.333 * 100), "torque 1/3 LRT");
});

test("Guards: bad starter type, tap out of range", () => {
  assert.ok(compute({ across_line_lra_a: 600, starter_type: "nope" }).error, "known type");
  assert.ok(compute({ across_line_lra_a: 600, starter_type: "autotransformer", tap_fraction: 1.5 }).error, "tap in (0,1]");
});
