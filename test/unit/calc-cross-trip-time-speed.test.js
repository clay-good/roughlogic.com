// spec-v2040 trip-time-speed reference: distance = speed x time, worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTripTimeSpeed } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("trip-time-speed: 120 mi at 60 mph with 15 min of stops is 2 h 15 min", () => {
  const r = computeTripTimeSpeed({ distance_mi: 120, speed_mph: 60, stop_min: 15, available_min: 0 });
  near(r.drive_min, 120);
  near(r.total_min, 135);
  assert.equal(r.total_text, "2 h 15 min");
  assert.equal(r.required_speed_mph, null);
});

test("trip-time-speed: arriving in 2 h needs 120 / 1.75 h = 68.57 mph", () => {
  const r = computeTripTimeSpeed({ distance_mi: 120, speed_mph: 60, stop_min: 15, available_min: 120 });
  near(r.required_speed_mph, 120 / 1.75);
  assert.match(r.verdict, /^Late at 60 mph by 15 minutes/);
});

test("trip-time-speed: 60 mi at 70 instead of 60 mph saves 8.57 minutes", () => {
  const slow = computeTripTimeSpeed({ distance_mi: 60, speed_mph: 60, stop_min: 0 });
  const fast = computeTripTimeSpeed({ distance_mi: 60, speed_mph: 70, stop_min: 0 });
  near(slow.total_min - fast.total_min, 60 - 360 / 7);
});
