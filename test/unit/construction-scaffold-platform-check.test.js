// OSHA 29 CFR 1926.451(b) scaffold platform check: value-pin (calc-construction.js).
//
// computeScaffoldPlatformCheck screens the platform dimensions: both gaps (between
// units and between platform and uprights) capped at 1 in, width >= 18 in, front
// edge <= 14 in from the work (or guarded), and the overhang limit set by the
// PLANK LENGTH -- 12 in for a platform 10 ft or less, 18 in for one over 10 ft --
// unless the cantilever is designed not to tip. Only the generic bounds sweeps
// drove it; no test pinned the values. These figures are from the federal
// regulation, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeScaffoldPlatformCheck } from "../../calc-construction.js";

test("Both gaps are capped at 1 in; the worst (and its source) governs", () => {
  const r = computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 19, gap_between_units_in: 0.75, gap_to_uprights_in: 1.5, overhang_in: 10, front_edge_gap_in: 12 });
  assert.equal(r.worst_gap_in, 1.5, "worst gap = max(0.75, 1.5)");
  assert.equal(r.gap_ok, false, "1.5 in > 1 in cap");
  assert.match(r.gap_source, /uprights/, "the upright gap governs here");
  // Both within 1 in passes.
  const ok = computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 19, gap_between_units_in: 1, gap_to_uprights_in: 0.5, overhang_in: 10, front_edge_gap_in: 12 });
  assert.equal(ok.gap_ok, true, "1 in is on the cap");
  assert.match(ok.gap_source, /adjacent units/, "the unit gap governs when it is larger");
});

test("Width must be at least 18 in", () => {
  assert.equal(computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 18, gap_between_units_in: 0, gap_to_uprights_in: 0, overhang_in: 10, front_edge_gap_in: 12 }).width_ok, true, "18 in on the line");
  const narrow = computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 16, gap_between_units_in: 0, gap_to_uprights_in: 0, overhang_in: 10, front_edge_gap_in: 12 });
  assert.equal(narrow.width_ok, false, "16 in is short");
  assert.equal(narrow.width_deficit_in, 2, "short by 2 in");
});

test("The overhang limit follows the plank length: 12 in <=10 ft, 18 in >10 ft", () => {
  // 8 ft plank -> 12 in limit; 15 in overhangs it.
  const short = computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 19, gap_between_units_in: 0, gap_to_uprights_in: 0, overhang_in: 15, front_edge_gap_in: 12 });
  assert.equal(short.long_plank, false, "8 ft <= 10 ft");
  assert.equal(short.max_overhang_in, 12, "short plank limit 12 in");
  assert.equal(short.overhang_within, false, "15 in > 12 in");
  assert.equal(short.overhang_excess_in, 3, "over by 3 in");
  // 11 ft plank, same 15 in overhang -> now within the 18 in limit.
  const long = computeScaffoldPlatformCheck({ plank_length_ft: 11, platform_width_in: 19, gap_between_units_in: 0, gap_to_uprights_in: 0, overhang_in: 15, front_edge_gap_in: 12 });
  assert.equal(long.long_plank, true, "11 ft > 10 ft");
  assert.equal(long.max_overhang_in, 18, "long plank limit 18 in");
  assert.equal(long.overhang_within, true, "15 in <= 18 in -> the same overhang now passes");
});

test("A designed cantilever is the overhang escape", () => {
  const over = computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 19, gap_between_units_in: 0, gap_to_uprights_in: 0, overhang_in: 15, front_edge_gap_in: 12, cantilever_designed: "no" });
  assert.equal(over.overhang_ok, false, "over the limit and not designed -> fails");
  const designed = computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 19, gap_between_units_in: 0, gap_to_uprights_in: 0, overhang_in: 15, front_edge_gap_in: 12, cantilever_designed: "yes" });
  assert.equal(designed.overhang_within, false, "still beyond the dimensional limit");
  assert.equal(designed.overhang_ok, true, "but a designed cantilever is accepted");
});

test("Front edge <= 14 in unless the front edge is protected", () => {
  const far = computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 19, gap_between_units_in: 0, gap_to_uprights_in: 0, overhang_in: 10, front_edge_gap_in: 20, front_edge_protected: "no" });
  assert.equal(far.front_within, false, "20 in > 14 in");
  assert.equal(far.front_ok, false, "and no front-edge protection -> fails");
  const guarded = computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 19, gap_between_units_in: 0, gap_to_uprights_in: 0, overhang_in: 10, front_edge_gap_in: 20, front_edge_protected: "yes" });
  assert.equal(guarded.front_ok, true, "guardrail/fall arrest is the escape");
});

test("passes requires every dimensional check (or its escape)", () => {
  const good = computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 19, gap_between_units_in: 0.5, gap_to_uprights_in: 0.75, overhang_in: 10, front_edge_gap_in: 12 });
  assert.equal(good.passes, true, "all within limits");
  const bad = computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 19, gap_between_units_in: 0.75, gap_to_uprights_in: 1.5, overhang_in: 15, front_edge_gap_in: 12 });
  assert.equal(bad.passes, false, "gap and overhang both fail");
});

test("Non-positive length/width and negative gaps are refused", () => {
  assert.ok(computeScaffoldPlatformCheck({ plank_length_ft: 0, platform_width_in: 19 }).error, "zero length refused");
  assert.ok(computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 0 }).error, "zero width refused");
  assert.ok(computeScaffoldPlatformCheck({ plank_length_ft: 8, platform_width_in: 19, gap_between_units_in: -1 }).error, "negative gap refused");
});
