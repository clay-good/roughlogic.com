// Marine propeller pitch selection (WOT-RPM rule of thumb): value-pin (calc-mechanic.js).
//
// computePropPitchSelection trims pitch to hit the rated WOT band:
//   pitch_change = (target_rpm - current_rpm) / rpm_per_inch  (~200 rpm per inch)
//   new_pitch = current_pitch - pitch_change ; lower = (pitch_change > 0)
// An engine under-revving (current below target) needs LESS pitch; over-revving needs MORE.
// Only the generic sweeps drove it. The per-inch RPM relation and the subtract-the-change
// direction are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePropPitchSelection } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("19 in pitch under-revving (5000 vs 5400 target) -> drop to 17 in", () => {
  const r = computePropPitchSelection({ current_pitch_in: 19, current_wot_rpm: 5000, target_wot_rpm: 5400, rpm_per_inch: 200 });
  assert.ok(near(r.pitch_change_in, (5400 - 5000) / 200), "change = (target - current) / rpm-per-inch");
  assert.equal(r.pitch_change_in, 2);
  assert.ok(near(r.new_pitch_in, 19 - 2), "new pitch = current - change");
  assert.equal(r.new_pitch_in, 17);
  assert.equal(r.lower, true, "an under-revving engine needs less pitch");
});

test("Over-revving (5600 vs 5400 target) calls for MORE pitch", () => {
  const r = computePropPitchSelection({ current_pitch_in: 19, current_wot_rpm: 5600, target_wot_rpm: 5400, rpm_per_inch: 200 });
  assert.equal(r.pitch_change_in, -1, "change is negative when current is above target");
  assert.equal(r.new_pitch_in, 20, "subtracting a negative change raises the pitch");
  assert.equal(r.lower, false);
});

test("A lower rpm-per-inch means each inch of pitch moves RPM more, so a bigger pitch step", () => {
  const soft = computePropPitchSelection({ current_pitch_in: 19, current_wot_rpm: 5000, target_wot_rpm: 5400, rpm_per_inch: 200 });
  const stiff = computePropPitchSelection({ current_pitch_in: 19, current_wot_rpm: 5000, target_wot_rpm: 5400, rpm_per_inch: 100 });
  assert.ok(near(stiff.pitch_change_in, soft.pitch_change_in * 2), "half the rpm-per-inch doubles the needed step");
});

test("Guards: non-positive pitch/rpm/rpm-per-inch, and a change that would zero the pitch", () => {
  assert.ok(computePropPitchSelection({ current_pitch_in: 0, current_wot_rpm: 5000, target_wot_rpm: 5400, rpm_per_inch: 200 }).error, "zero pitch refused");
  assert.ok(computePropPitchSelection({ current_pitch_in: 19, current_wot_rpm: 0, target_wot_rpm: 5400, rpm_per_inch: 200 }).error, "zero current RPM refused");
  assert.ok(computePropPitchSelection({ current_pitch_in: 19, current_wot_rpm: 2000, target_wot_rpm: 6000, rpm_per_inch: 200 }).error, "a non-positive computed pitch refused");
});
