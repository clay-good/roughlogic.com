// MUTCD merging-taper length (lane closure): value-pin (calc-construction.js).
//
// computeTrafficTaperLength gives the MUTCD merging-taper length L for a lane
// closure: for 40 mph or less, L = W S^2 / 60 (speed squared); for 45 mph or more,
// L = W S (linear) -- a deliberate step that lengthens the taper at higher speed.
// The channelizing devices along it are ceil(L / spacing) + 1. Only the generic
// sweeps drove it. Both branches are the MUTCD taper identity, authored here from
// the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTrafficTaperLength } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Low speed (<= 40 mph): L = W S^2 / 60", () => {
  const r = computeTrafficTaperLength({ offset_width_ft: 12, speed_mph: 30, device_spacing_ft: 40 });
  assert.ok(near(r.taper_length_ft, 12 * 30 * 30 / 60), "12 x 30^2 / 60 = 180 ft");
  assert.ok(near(r.taper_length_ft, 180), "180 ft");
  assert.match(r.branch, /low speed/, "low-speed branch");
});

test("High speed (>= 45 mph): L = W S", () => {
  const r = computeTrafficTaperLength({ offset_width_ft: 12, speed_mph: 55, device_spacing_ft: 40 });
  assert.ok(near(r.taper_length_ft, 12 * 55), "12 x 55 = 660 ft");
  assert.ok(near(r.taper_length_ft, 660), "660 ft");
  assert.match(r.branch, /high speed/, "high-speed branch");
  const sixty = computeTrafficTaperLength({ offset_width_ft: 12, speed_mph: 60, device_spacing_ft: 40 });
  assert.ok(near(sixty.taper_length_ft, 720), "12 x 60 = 720 ft (classic MUTCD figure)");
});

test("The branch step is at 40/45 mph: 40 uses the squared form, 45 the linear", () => {
  const low = computeTrafficTaperLength({ offset_width_ft: 12, speed_mph: 40, device_spacing_ft: 40 });
  assert.ok(near(low.taper_length_ft, 12 * 40 * 40 / 60), "40 mph still W S^2 / 60 = 320 ft");
  assert.ok(near(low.taper_length_ft, 320), "320 ft");
  const high = computeTrafficTaperLength({ offset_width_ft: 12, speed_mph: 45, device_spacing_ft: 40 });
  assert.ok(near(high.taper_length_ft, 12 * 45), "45 mph is W S = 540 ft");
  assert.ok(near(high.taper_length_ft, 540), "540 ft");
  // The step is an UPWARD jump: 45 mph (540) exceeds the squared value at 40 (320).
  assert.ok(high.taper_length_ft > low.taper_length_ft, "the high-speed taper is longer");
});

test("Devices = ceil(L / spacing) + 1", () => {
  const r = computeTrafficTaperLength({ offset_width_ft: 12, speed_mph: 55, device_spacing_ft: 40 });
  assert.equal(r.devices, Math.ceil(660 / 40) + 1, "ceil(16.5) + 1 = 18");
  assert.equal(r.devices, 18, "18 devices");
  const low = computeTrafficTaperLength({ offset_width_ft: 12, speed_mph: 30, device_spacing_ft: 40 });
  assert.equal(low.devices, 6, "ceil(180/40) + 1 = ceil(4.5) + 1 = 6");
});

test("Taper scales with the offset width W", () => {
  const base = computeTrafficTaperLength({ offset_width_ft: 12, speed_mph: 55, device_spacing_ft: 40 });
  const half = computeTrafficTaperLength({ offset_width_ft: 6, speed_mph: 55, device_spacing_ft: 40 });
  assert.ok(near(half.taper_length_ft, base.taper_length_ft / 2), "half the offset, half the taper");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeTrafficTaperLength({ offset_width_ft: 0, speed_mph: 55, device_spacing_ft: 40 }).error, "zero offset refused");
  assert.ok(computeTrafficTaperLength({ offset_width_ft: 12, speed_mph: 0, device_spacing_ft: 40 }).error, "zero speed refused");
  assert.ok(computeTrafficTaperLength({ offset_width_ft: 12, speed_mph: 55, device_spacing_ft: 0 }).error, "zero spacing refused");
});
