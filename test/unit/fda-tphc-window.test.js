// FDA Food Code Time as a Public Health Control: value-pin + projection anchors
// (calc-kitchen.js).
//
// TPHC_WINDOWS gives the hold windows of FDA Food Code 3-501.19: a cold 4-hour
// option (no temperature condition), a cold 6-hour option (the food must stay at
// or below 70 F), and a hot 4-hour option (food starting at or above 135 F). The
// mutation screen (docs/table-mutation-screen.md) found the window hours held by
// no test. A wrong window over-states how long a kitchen may hold food off
// temperature control -- a food-safety defect -- so the hours are value-pinned to
// the Food Code, and the 41/70/135 F thresholds that gate the options with them.
//
// computeTphcWindow exposes window_hr, the mark-plus-window discard time, and a
// first-order Newtonian warming projection T(t) = ambient - (ambient - start) *
// exp(-t/tau) used to decide whether the 6-hour option holds below 70 F. The
// documented worked anchors are pinned: potato salad marked at 41 F into a 75 F
// room (tau = 4 hr) reads 67.4 F at six hours and reaches 70 F at 7.67 hr (so the
// 6-hour option is supportable); the same pan in a 90 F kitchen crosses 70 F at
// 3.58 hr (so only the 4-hour option is available).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTphcWindow } from "../../calc-kitchen.js";

test("FDA 3-501.19: the hold windows are 4 h (cold), 6 h (cold, <= 70 F), 4 h (hot)", () => {
  assert.equal(computeTphcWindow({ window_option: "cold_4", start_temp_f: 41, ambient_f: 75 }).window_hr, 4);
  assert.equal(computeTphcWindow({ window_option: "cold_6", start_temp_f: 41, ambient_f: 75 }).window_hr, 6);
  assert.equal(computeTphcWindow({ window_option: "hot_4", start_temp_f: 140, ambient_f: 75 }).window_hr, 4);
});

test("FDA 3-501.19: the discard time is the mark time plus the window", () => {
  const six = computeTphcWindow({ mark_time: "10:30", window_option: "cold_6", start_temp_f: 41, ambient_f: 75 });
  assert.equal(six.discard_time, "4:30 pm"); // 10:30 + 6 h
  const four = computeTphcWindow({ mark_time: "10:30", window_option: "cold_4", start_temp_f: 41, ambient_f: 75 });
  assert.equal(four.discard_time, "2:30 pm"); // 10:30 + 4 h
});

test("FDA 3-501.19: the 41 F cold ceiling and 135 F hot floor gate the options", () => {
  assert.ok(computeTphcWindow({ window_option: "cold_6", start_temp_f: 50, ambient_f: 75 }).error, "cold option rejects a start above 41 F");
  assert.ok(computeTphcWindow({ window_option: "cold_4", start_temp_f: 42, ambient_f: 75 }).error, "cold 4 h rejects a start above 41 F");
  assert.ok(computeTphcWindow({ window_option: "hot_4", start_temp_f: 130, ambient_f: 75 }).error, "hot option rejects a start below 135 F");
});

test("FDA 3-501.19: the Newtonian projection matches the documented potato-salad anchors", () => {
  // 41 F into a 75 F room, tau = 4 hr, 6 h window.
  const r = computeTphcWindow({ window_option: "cold_6", start_temp_f: 41, ambient_f: 75, tau_hr: 4 });
  assert.ok(Math.abs(r.projected_temp_f - 67.41) < 0.1, `projected ${r.projected_temp_f} F ~ 67.4 F`);
  assert.ok(Math.abs(r.time_to_70_hr - 7.667) < 0.02, `time to 70 F ${r.time_to_70_hr} hr ~ 7.67 hr`);
  assert.match(r.six_hour_supportable, /^supportable/, "stays below 70 F through the window");
});

test("FDA 3-501.19: a hot room crosses 70 F inside the window, so only the 4-hour option holds", () => {
  const r = computeTphcWindow({ window_option: "cold_6", start_temp_f: 41, ambient_f: 90, tau_hr: 4 });
  assert.ok(Math.abs(r.time_to_70_hr - 3.584) < 0.02, `time to 70 F ${r.time_to_70_hr} hr ~ 3.58 hr`);
  assert.match(r.six_hour_supportable, /^not supportable/, "crosses 70 F before the window ends");
});

test("FDA 3-501.19: warming is monotonic -- a hotter room always projects a hotter product and a sooner 70 F crossing", () => {
  let prevTemp = -Infinity;
  let prevCross = Infinity;
  for (const ambient_f of [72, 75, 80, 85, 90, 95]) {
    const r = computeTphcWindow({ window_option: "cold_6", start_temp_f: 41, ambient_f, tau_hr: 4 });
    assert.ok(r.projected_temp_f > prevTemp, `ambient ${ambient_f}: projected temp should rise`);
    assert.ok(r.time_to_70_hr < prevCross, `ambient ${ambient_f}: 70 F crossing should come sooner`);
    prevTemp = r.projected_temp_f;
    prevCross = r.time_to_70_hr;
  }
});
