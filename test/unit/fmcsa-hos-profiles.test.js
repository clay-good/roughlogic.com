// FMCSA hours-of-service limits: completeness (calc-trucking.js).
//
// HOS_PROFILES carries the drive, on-duty-window, weekly, and off-duty-reset
// limits from FMCSA 49 CFR 395.3 (property) and 395.5 (passenger). A mutation
// screen (docs/table-mutation-screen.md) found most of its numbers held by no
// test. These are federal driver-fatigue limits; a wrong value overstates how
// long a driver may legally stay behind the wheel.
//
// Values authored here from 49 CFR 395, not copied from the code. For each
// profile the fresh-driver remaining hours pin drive_max / on_duty_window /
// weekly_max, and an off-duty event at the reset threshold pins
// off_duty_reset_hr. (weekly_window_days is not used by computeHOS, which takes
// weekly hours already used as an input, so it is not held here.)

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHOS } from "../../calc-trucking.js";

// [profile, drive_max, on_duty_window, weekly_max, off_duty_reset_hr]
const HOS = [
  ["property_70_8", 11, 14, 70, 10],
  ["property_60_7", 11, 14, 60, 10],
  ["passenger_70_7", 10, 15, 60, 8],
  ["passenger_70_8", 10, 15, 70, 8],
];

test("FMCSA 49 CFR 395: computeHOS pins drive, window, weekly, and reset limits", () => {
  for (const [profile, driveMax, window, weeklyMax, reset] of HOS) {
    // Fresh driver: remaining == each limit.
    const fresh = computeHOS({ profile, events: [], weekly_on_duty_used_hr: 0 });
    assert.ok(!fresh.error, `${profile}: ${fresh.error || "ok"}`);
    assert.equal(fresh.drive_remaining, driveMax, `${profile} drive_max`);
    assert.equal(fresh.on_duty_remaining, window, `${profile} on_duty_window`);
    assert.equal(fresh.weekly_remaining, weeklyMax, `${profile} weekly_max`);

    // Off-duty at the reset threshold clears the shift; just under it does not.
    const afterReset = computeHOS({ profile, events: [{ kind: "drive", hours: 5 }, { kind: "off_duty", hours: reset }] });
    assert.equal(afterReset.drive_remaining, driveMax, `${profile} off-duty ${reset} h resets`);
    const noReset = computeHOS({ profile, events: [{ kind: "drive", hours: 5 }, { kind: "off_duty", hours: reset - 0.5 }] });
    assert.equal(noReset.drive_remaining, driveMax - 5, `${profile} off-duty ${reset - 0.5} h does not reset`);
  }
});
