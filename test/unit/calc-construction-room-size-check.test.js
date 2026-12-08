// spec-v2036 room-size-check, authored from IRC 2024 R304 / R305, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeRoomSizeCheck } from "../../calc-construction.js";

test("room-size-check: a 10 x 9 bedroom with an 8 ft ceiling passes", () => {
  // 90 sq ft >= 70 (20 over); narrowest side 9 >= 7 (2 over); 8 ft >= 7 ft (1 over).
  const r = computeRoomSizeCheck({});
  assert.equal(r.countable_area_sqft, 90);
  assert.equal(r.area_margin_sqft, 20);
  assert.equal(r.dim_margin_ft, 2);
  assert.equal(r.ceiling_margin_ft, 1);
  assert.equal(r.passes, true);
});

test("room-size-check: R304 area and dimension each fail on their own", () => {
  // 10 x 6.5 = 65 sq ft (5 short) and 6.5 ft wide (0.5 short).
  const narrow = computeRoomSizeCheck({ width_ft: 6.5 });
  assert.equal(narrow.area_ok, false);
  assert.equal(narrow.dim_ok, false);
  // 8 x 8 = 64 sq ft: wide enough, too small.
  const small = computeRoomSizeCheck({ length_ft: 8, width_ft: 8 });
  assert.equal(small.dim_ok, true);
  assert.equal(small.area_ok, false);
  // Floor under a 5 ft ceiling does not count: 10 x 9 - 25 = 65 sq ft, short.
  assert.equal(computeRoomSizeCheck({ area_below_5ft_sqft: 25 }).area_ok, false);
});

test("room-size-check: R305 ceiling heights and the sloped-ceiling half rule", () => {
  // Bathroom 6 ft 9 in passes the 6 ft 8 in minimum; a bedroom at 6 ft 9 in does not.
  assert.equal(computeRoomSizeCheck({ room_type: "bath_laundry", ceiling_height_ft: 6.75 }).ceiling_ok, true);
  assert.equal(computeRoomSizeCheck({ ceiling_height_ft: 6.75 }).ceiling_ok, false);
  // Kitchen: no area minimum.
  assert.equal(computeRoomSizeCheck({ room_type: "kitchen", length_ft: 6, width_ft: 5 }).area_ok, null);
  // Sloped 12 x 12 attic room: half of 70 = 35 sq ft must have 7 ft; 30 fails, 40 passes.
  assert.equal(computeRoomSizeCheck({ length_ft: 12, width_ft: 12, area_below_5ft_sqft: 30, full_height_area_sqft: 30 }).ceiling_ok, false);
  assert.equal(computeRoomSizeCheck({ length_ft: 12, width_ft: 12, area_below_5ft_sqft: 30, full_height_area_sqft: 40 }).passes, true);
});
