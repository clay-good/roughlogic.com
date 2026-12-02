// IRC R312 / IBC 1015 & 1014 guard and handrail dimensional check: value-pin
// (calc-construction.js).
//
// computeGuardHandrailCheck applies the dimensional minimums for guards and
// handrails: a guard is required where the walking surface is more than 30 in
// above the floor or grade below (IRC R312.1.1 / IBC 1015.2); the guard must be
// at least 36 in residential (IRC R312.1.2), 34 in on the open side of a
// residential stair, or 42 in commercial (IBC 1015.3); infill must reject a 4 in
// sphere (4-3/8 in on a residential stair; IRC R312.1.3 / IBC 1015.4); and a
// stair handrail sits 34-38 in above the nosings (IRC R311.7.8.1 / IBC 1014.2).
// Only the generic bounds sweeps drove it; no test pinned the values. These are
// the published code figures, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGuardHandrailCheck } from "../../calc-construction.js";

test("Residential level run: 36 in guard, 4 in sphere, no handrail", () => {
  const r = computeGuardHandrailCheck({ occupancy: "residential", surface_height_in: 48, measured_guard_in: 36, measured_infill_gap_in: 4, at_stairs: "no", measured_handrail_in: 0 });
  assert.equal(r.guard_required, true, "48 in surface > 30 in -> guard required");
  assert.equal(r.min_guard, 36, "residential level guard minimum is 36 in");
  assert.equal(r.max_infill, 4.0, "level infill rejects a 4 in sphere");
  assert.equal(r.guard_ok, true, "36 in meets the 36 in minimum");
  assert.equal(r.infill_ok, true, "4 in is at the 4 in limit");
  assert.equal(r.handrail_ok, true, "no handrail required off a stair");
  assert.equal(r.all_pass, true);
});

test("Commercial guard minimum is 42 in", () => {
  const ok = computeGuardHandrailCheck({ occupancy: "commercial", surface_height_in: 60, measured_guard_in: 42, measured_infill_gap_in: 3.5, at_stairs: "no", measured_handrail_in: 0 });
  assert.equal(ok.min_guard, 42, "commercial guard minimum is 42 in");
  assert.equal(ok.guard_ok, true, "42 in meets the commercial minimum");
  assert.equal(ok.all_pass, true);
  // A 36 in guard that passes residential FAILS commercial.
  const bad = computeGuardHandrailCheck({ occupancy: "commercial", surface_height_in: 60, measured_guard_in: 36, measured_infill_gap_in: 3.5, at_stairs: "no", measured_handrail_in: 0 });
  assert.equal(bad.guard_ok, false, "36 in < 42 in commercial minimum");
  assert.equal(bad.all_pass, false);
});

test("Residential stair: 34 in guard, 4-3/8 in sphere, 34-38 in handrail", () => {
  const r = computeGuardHandrailCheck({ occupancy: "residential", surface_height_in: 40, measured_guard_in: 34, measured_infill_gap_in: 4.375, at_stairs: "yes", measured_handrail_in: 36 });
  assert.equal(r.min_guard, 34, "open side of a residential stair allows a 34 in guard");
  assert.equal(r.max_infill, 4.375, "a residential stair allows a 4-3/8 in sphere");
  assert.equal(r.guard_ok, true, "34 in meets the stair minimum");
  assert.equal(r.infill_ok, true, "4.375 in is at the stair limit");
  assert.equal(r.handrail_ok, true, "36 in is within 34-38 in");
  assert.equal(r.all_pass, true);
});

test("Commercial stair keeps the 4 in sphere, not 4-3/8 in", () => {
  const r = computeGuardHandrailCheck({ occupancy: "commercial", surface_height_in: 40, measured_guard_in: 42, measured_infill_gap_in: 4.3, at_stairs: "yes", measured_handrail_in: 36 });
  assert.equal(r.max_infill, 4.0, "a commercial stair holds the 4 in sphere");
  assert.equal(r.infill_ok, false, "4.3 in > 4 in on a commercial stair");
  assert.equal(r.all_pass, false);
});

test("Handrail outside 34-38 in fails; the band is both-sided", () => {
  const low = computeGuardHandrailCheck({ occupancy: "residential", surface_height_in: 40, measured_guard_in: 34, measured_infill_gap_in: 4, at_stairs: "yes", measured_handrail_in: 33 });
  assert.equal(low.handrail_ok, false, "33 in is below 34 in");
  const high = computeGuardHandrailCheck({ occupancy: "residential", surface_height_in: 40, measured_guard_in: 34, measured_infill_gap_in: 4, at_stairs: "yes", measured_handrail_in: 39 });
  assert.equal(high.handrail_ok, false, "39 in is above 38 in");
  const edge34 = computeGuardHandrailCheck({ occupancy: "residential", surface_height_in: 40, measured_guard_in: 34, measured_infill_gap_in: 4, at_stairs: "yes", measured_handrail_in: 34 });
  assert.equal(edge34.handrail_ok, true, "34 in is in band");
  const edge38 = computeGuardHandrailCheck({ occupancy: "residential", surface_height_in: 40, measured_guard_in: 34, measured_infill_gap_in: 4, at_stairs: "yes", measured_handrail_in: 38 });
  assert.equal(edge38.handrail_ok, true, "38 in is in band");
});

test("A surface 30 in or less needs no guard", () => {
  const r = computeGuardHandrailCheck({ occupancy: "residential", surface_height_in: 30, measured_guard_in: 0, measured_infill_gap_in: 10, at_stairs: "no", measured_handrail_in: 0 });
  assert.equal(r.guard_required, false, "exactly 30 in is not more than 30 in");
  assert.equal(r.guard_ok, true, "no guard required -> guard check passes");
  // Just over 30 in flips it on.
  const over = computeGuardHandrailCheck({ occupancy: "residential", surface_height_in: 30.5, measured_guard_in: 0, measured_infill_gap_in: 2, at_stairs: "no", measured_handrail_in: 0 });
  assert.equal(over.guard_required, true, "30.5 in > 30 in -> guard required");
  assert.equal(over.guard_ok, false, "a 0 in guard fails once required");
});

test("Bad occupancy and a blank surface height are refused", () => {
  assert.ok(computeGuardHandrailCheck({ occupancy: "industrial", surface_height_in: 48 }).error, "bad occupancy refused");
  assert.ok(computeGuardHandrailCheck({ occupancy: "residential", surface_height_in: 0 }).error, "blank surface height refused");
  assert.ok(computeGuardHandrailCheck({ occupancy: "residential", surface_height_in: 48, measured_guard_in: -1 }).error, "negative guard refused");
});
