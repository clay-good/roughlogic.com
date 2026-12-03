// Advance warning sign spacing (MUTCD Table 6C-1): value-pin (calc-construction.js).
//
// computeAdvanceWarningSignSpacing lays out the A/B/C advance warning sign series
// from MUTCD Table 6C-1 (urban-low 100/100/100, urban-high 350/350/350, rural
// 500/500/500, expressway 1000/1500/2640 ft), cumulating the positions upstream
// (A, A+B, A+B+C) so the farthest sign is the first a driver sees; checks the
// 1,500 ft open-highway area, the rural 8-to-12x-speed / urban 4-to-8x-speed
// placement, and a flagger queue (vol/60 x cycle x spacing). Only the generic
// sweeps drove it. The table distances and placement multipliers are the MUTCD
// values, authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAdvanceWarningSignSpacing } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("MUTCD Table 6C-1 A/B/C distances by road type", () => {
  assert.ok(near(computeAdvanceWarningSignSpacing({ road_type: "urban-low", sign_count: 3 }).a_ft, 100), "urban-low A = 100 ft");
  assert.ok(near(computeAdvanceWarningSignSpacing({ road_type: "urban-high", sign_count: 3 }).a_ft, 350), "urban-high A = 350 ft");
  assert.ok(near(computeAdvanceWarningSignSpacing({ road_type: "rural", sign_count: 3 }).a_ft, 500), "rural A = 500 ft");
  const exp = computeAdvanceWarningSignSpacing({ road_type: "expressway", sign_count: 3 });
  assert.ok(near(exp.a_ft, 1000), "expressway A = 1000 ft");
  assert.ok(near(exp.b_ft, 1500), "expressway B = 1500 ft");
  assert.ok(near(exp.c_ft, 2640), "expressway C = 2640 ft (half a mile)");
});

test("Positions cumulate upstream: A, A+B, A+B+C", () => {
  const r = computeAdvanceWarningSignSpacing({ road_type: "rural", sign_count: 3 });
  assert.deepEqual(r.positions_ft, [500, 1000, 1500], "500, 1000, 1500 ft");
  assert.ok(near(r.first_sign_ft, 500 + 500 + 500), "the farthest (first-seen) sign at A+B+C = 1500 ft");
  assert.ok(near(r.total_ft, 1500), "advance warning area 1500 ft");
  const exp = computeAdvanceWarningSignSpacing({ road_type: "expressway", sign_count: 3 });
  assert.deepEqual(exp.positions_ft, [1000, 2500, 5140], "expressway 1000, 2500, 5140 ft");
});

test("Fewer signs truncate the series", () => {
  const two = computeAdvanceWarningSignSpacing({ road_type: "rural", sign_count: 2 });
  assert.deepEqual(two.positions_ft, [500, 1000], "two signs at A and A+B");
  assert.ok(near(two.first_sign_ft, 1000), "first-seen at 1000 ft");
  const one = computeAdvanceWarningSignSpacing({ road_type: "rural", sign_count: 1 });
  assert.deepEqual(one.positions_ft, [500], "one sign at A");
});

test("Open-highway area is 1,500 ft or more", () => {
  const rural = computeAdvanceWarningSignSpacing({ road_type: "rural", sign_count: 3 });
  assert.equal(rural.open_highway_ok, true, "rural 3-sign series reaches exactly 1,500 ft");
  const urban = computeAdvanceWarningSignSpacing({ road_type: "urban-low", sign_count: 3 });
  assert.ok(near(urban.total_ft, 300), "urban-low only reaches 300 ft");
  assert.equal(urban.open_highway_ok, false, "under 1,500 ft");
});

test("Rural placement: first sign 8-12x speed; urban: nearest sign 4-8x speed", () => {
  const rural = computeAdvanceWarningSignSpacing({ road_type: "rural", sign_count: 3, speed_mph: 55 });
  assert.ok(near(rural.speed_rule_min_ft, 8 * 55), "8 x 55 = 440 ft minimum");
  assert.ok(near(rural.speed_rule_max_ft, 12 * 55), "12 x 55 = 660 ft");
  assert.equal(rural.speed_rule_ok, true, "the 1,500 ft first sign clears 440 ft");
  const urban = computeAdvanceWarningSignSpacing({ road_type: "urban-low", sign_count: 3, speed_mph: 30 });
  assert.ok(near(urban.speed_rule_min_ft, 4 * 30), "4 x 30 = 120 ft minimum");
  assert.ok(near(urban.speed_rule_max_ft, 8 * 30), "8 x 30 = 240 ft");
  assert.equal(urban.speed_rule_ok, false, "the 100 ft nearest sign is short of 120 ft");
});

test("Flagger queue = (volume/60) x cycle x vehicle spacing", () => {
  const r = computeAdvanceWarningSignSpacing({ road_type: "rural", sign_count: 3, approach_volume_vph: 600, flagger_cycle_min: 5, vehicle_spacing_ft: 25 });
  assert.ok(near(r.queued_vehicles, 600 / 60 * 5), "600 vph over a 5-min cycle = 50 vehicles");
  assert.ok(near(r.queue_length_ft, 50 * 25), "50 vehicles x 25 ft = 1,250 ft");
  assert.equal(r.queue_passes_first_sign, false, "1,250 ft queue stays inside the 1,500 ft area");
  const heavy = computeAdvanceWarningSignSpacing({ road_type: "rural", sign_count: 3, approach_volume_vph: 1200, flagger_cycle_min: 5, vehicle_spacing_ft: 25 });
  assert.ok(near(heavy.queue_length_ft, 100 * 25), "1,200 vph -> 100 vehicles -> 2,500 ft");
  assert.equal(heavy.queue_passes_first_sign, true, "2,500 ft outruns the 1,500 ft signing");
});

test("Bad road type, sign count, and negative inputs are refused", () => {
  assert.ok(computeAdvanceWarningSignSpacing({ road_type: "gravel", sign_count: 3 }).error, "bad road type refused");
  assert.ok(computeAdvanceWarningSignSpacing({ road_type: "rural", sign_count: 4 }).error, "4 signs refused");
  assert.ok(computeAdvanceWarningSignSpacing({ road_type: "rural", sign_count: 3, speed_mph: -5 }).error, "negative speed refused");
  assert.ok(computeAdvanceWarningSignSpacing({ road_type: "rural", sign_count: 3, approach_volume_vph: 600, flagger_cycle_min: 5, vehicle_spacing_ft: 0 }).error, "queue without a spacing refused");
});
