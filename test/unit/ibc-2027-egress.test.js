// The IBC Chapter 10 egress tiles were checked against the 2027 IBC printing on
// 2026-10-17. Most limits are unchanged; these are the two behaviors that moved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeEgressCapacity } from "../../calc-construction.js";
import { computeEgressLightingCheck } from "../../calc-elecdesign.js";

// IBC 2027 1006.3.3 item 4 (item 3 in 2021) lets Group R-3 and R-4 have one exit
// at any occupant load. The tile had filed R-4 under the 10-occupant row, so a
// 20-occupant R-4 story was told it needed two exits.
test("R-3 / R-4 stories need one exit at any occupant load", () => {
  const r = computeEgressCapacity({ occupant_load: 40, occupancy_group: "R3-R4", story: "first" });
  assert.equal(r.exits_required, 1);
  const r1 = computeEgressCapacity({ occupant_load: 40, occupancy_group: "I1-I3-I4-R1-R4", story: "first" });
  assert.equal(r1.exits_required, 2);
  // The Table 1006.3.2 counts above 500 still apply to everyone else.
  assert.equal(computeEgressCapacity({ occupant_load: 600, occupancy_group: "A-B-E-F-M-U" }).exits_required, 3);
});

// --- IBC Chapter 10 constants the two tests above do not pin ---
// The single-exit occupant maxima (Table 1006.3.2 / 1006.3.3), the egress-width
// factors per occupant (1005.3.1 / 1005.3.2), the exits-required ladder, and the
// interior-stairway minimum width (1011.2) are all held by no value test. A
// wrong value under-provides exit capacity (a life-safety defect), so each is
// pinned here, authored from the IBC, not read from the code.

test("IBC Table 1006.3.2/.3: computeEgressCapacity reports each group's single-exit max", () => {
  // First-story maxima by occupancy group.
  const first = { "A-B-E-F-M-U": 49, "B-F-M": 49, "S": 29, "I1-I3-I4-R1-R4": 10, "H4-H5": 10, "H2-H3": 3 };
  for (const [group, max] of Object.entries(first)) {
    assert.equal(computeEgressCapacity({ occupant_load: 5, occupancy_group: group, story: "first" }).single_exit_max, max, `${group} first`);
  }
  // Only B/F/M and S keep a single exit on the second story (29 occupants);
  // everything else drops to zero (two exits required at any load).
  assert.equal(computeEgressCapacity({ occupant_load: 5, occupancy_group: "B-F-M", story: "second" }).single_exit_max, 29, "B-F-M second");
  assert.equal(computeEgressCapacity({ occupant_load: 5, occupancy_group: "S", story: "second" }).single_exit_max, 29, "S second");
  assert.equal(computeEgressCapacity({ occupant_load: 5, occupancy_group: "A-B-E-F-M-U", story: "second" }).single_exit_max, 0, "A-B-E second");
});

test("IBC 1005.3.1/.2: the egress-width factor per occupant is 0.15 / 0.2 / 0.3", () => {
  const f = (path, sprinklered) => computeEgressCapacity({ occupant_load: 100, occupancy_group: "A-B-E-F-M-U", path, sprinklered }).factor;
  assert.equal(f("level", true), 0.15, "sprinklered level/door/ramp");
  assert.equal(f("level", false), 0.2, "unsprinklered level");
  assert.equal(f("stair", true), 0.2, "sprinklered stair");
  assert.equal(f("stair", false), 0.3, "unsprinklered stair");
});

test("IBC 1006.3.2: the exits-required ladder steps at 500 and 1000 occupants", () => {
  // A-B-E-F-M-U single-exit max is 49, so loads above it use the multi-exit ladder.
  const n = (load) => computeEgressCapacity({ occupant_load: load, occupancy_group: "A-B-E-F-M-U" }).exits_required;
  assert.equal(n(500), 2, "<=500 -> 2");
  assert.equal(n(501), 3, ">500 -> 3");
  assert.equal(n(1000), 3, "<=1000 -> 3");
  assert.equal(n(1001), 4, ">1000 -> 4");
});

test("IBC 1011.2: an interior exit stairway is at least 44 in, or 36 in below 50 occupants", () => {
  // A low occupant load makes the component minimum govern (per_exit_in == the floor).
  assert.equal(computeEgressCapacity({ occupant_load: 40, occupancy_group: "A-B-E-F-M-U", path: "stair" }).per_exit_in, 36, "<50 occupants -> 36 in");
  assert.equal(computeEgressCapacity({ occupant_load: 60, occupancy_group: "A-B-E-F-M-U", path: "stair" }).per_exit_in, 44, ">=50 occupants -> 44 in");
});

// IBC 1008.2.1 asks for 10 fc (an average, in 2027) on an interior exit stairway
// in use; the tile had checked only the 1 fc walking-surface floor.
test("stairway mode holds the average to 10 fc and keeps the 1 fc floor", () => {
  assert.equal(computeEgressLightingCheck({ avg_fc: 12, min_fc: 2, max_fc: 20, mode: "stairway" }).pass, true);
  assert.equal(computeEgressLightingCheck({ avg_fc: 8, min_fc: 2, max_fc: 20, mode: "stairway" }).pass, false);
  assert.equal(computeEgressLightingCheck({ avg_fc: 12, min_fc: 0.5, max_fc: 20, mode: "stairway" }).pass, false);
  // The same readings pass the general 1 fc rule, so the mode is what changed the answer.
  assert.equal(computeEgressLightingCheck({ avg_fc: 8, min_fc: 2, max_fc: 20, mode: "normal" }).pass, true);
});
