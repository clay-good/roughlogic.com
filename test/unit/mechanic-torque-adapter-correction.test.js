// Torque-adapter (crowfoot) correction: value-pin (calc-mechanic.js).
//
// computeTorqueAdapterCorrection is the standard crowfoot/extension relation (Snap-on / AC 43.13):
//   effective extension = E cos(angle) ; TW = TA x L / (L + E cos(angle))
//   uncorrected (if set to target) = TA x (L + E cos)/L
//   at 90 degrees cos = 0, so no correction is needed
// Only the generic sweeps drove it. The L/(L + E cos) correction and the 90-degree null are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTorqueAdapterCorrection } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 ft-lb target, 18 in wrench, 3 in in-line crowfoot -> dial 85.7 (-14.3%)", () => {
  const r = computeTorqueAdapterCorrection({ target_torque_ftlb: 100, wrench_length_in: 18, adapter_length_in: 3, adapter_angle_deg: 0 });
  assert.ok(near(r.effective_extension_in, 3 * Math.cos(0)), "in-line: full 3 in adds to the lever");
  assert.ok(near(r.wrench_setting_ftlb, 100 * 18 / (18 + 3)), "TW = TA L / (L + E cos)");
  assert.ok(near(r.wrench_setting_ftlb, 85.71428571428571));
  assert.ok(near(r.uncorrected_actual_ftlb, 100 * (18 + 3) / 18), "if dialed to target instead, the fastener sees more");
  assert.ok(near(r.uncorrected_actual_ftlb, 116.66666666666667));
  assert.ok(near(r.correction_pct, (r.wrench_setting_ftlb - 100) / 100 * 100));
  assert.ok(near(r.correction_pct, -14.28571428571429));
});

test("A 90-degree crowfoot adds no effective lever, so no correction is needed", () => {
  const r = computeTorqueAdapterCorrection({ target_torque_ftlb: 100, wrench_length_in: 18, adapter_length_in: 3, adapter_angle_deg: 90 });
  assert.ok(near(r.effective_extension_in, 0, 1e-12), "cos(90) = 0 -> no added lever");
  assert.ok(near(r.wrench_setting_ftlb, 100), "dial equals the target");
  assert.ok(near(r.correction_pct, 0, 1e-9));
});

test("A longer in-line adapter widens the correction", () => {
  const short = computeTorqueAdapterCorrection({ target_torque_ftlb: 100, wrench_length_in: 18, adapter_length_in: 3, adapter_angle_deg: 0 });
  const long = computeTorqueAdapterCorrection({ target_torque_ftlb: 100, wrench_length_in: 18, adapter_length_in: 6, adapter_angle_deg: 0 });
  assert.ok(long.wrench_setting_ftlb < short.wrench_setting_ftlb, "a 6 in crowfoot needs a lower dial than a 3 in");
  assert.ok(near(long.wrench_setting_ftlb, 100 * 18 / (18 + 6)));
});

test("Guards: non-positive target/wrench and a negative adapter length are refused", () => {
  assert.ok(computeTorqueAdapterCorrection({ target_torque_ftlb: 0, wrench_length_in: 18, adapter_length_in: 3 }).error, "zero target refused");
  assert.ok(computeTorqueAdapterCorrection({ target_torque_ftlb: 100, wrench_length_in: 0, adapter_length_in: 3 }).error, "zero wrench refused");
  assert.ok(computeTorqueAdapterCorrection({ target_torque_ftlb: 100, wrench_length_in: 18, adapter_length_in: -1 }).error, "negative adapter refused");
});
