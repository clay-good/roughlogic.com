// Roof storm-drain capacity tables: structural invariants (calc-drainage.js).
//
// ROOF_HORIZ_2027 (IPC 2027 Table 1106.2.3.1, horizontal storm-drain capacity
// by pipe size and slope, per material) is a large empirical table the mutation
// screen (docs/table-mutation-screen.md) flagged with 118 of 135 values held by
// no test. Its exact gpm figures need the IPC, which is not freely available to
// verify here -- but the table's SHAPE is physically required and can be pinned
// without the publisher:
//   1. capacity strictly increases with pipe size (the code already guards this
//      with _roofMonotonic and errors if broken -- exercised here across every
//      material and slope, which no other test did);
//   2. capacity increases with slope, so for a fixed storm flow the selected
//      drain is non-increasing as the slope steepens;
//   3. a smoother pipe carries more, so for a fixed flow and slope the selected
//      drain is non-decreasing from PVC to new cast iron to aged cast iron.
// A transcription error that breaks the required ordering is caught; this does
// not verify the absolute gpm values (which need the IPC table).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRoofDrainSizing } from "../../calc-drainage.js";

const MATERIALS = ["pvc", "cast-iron-new", "cast-iron-aged"]; // smoothest -> roughest
const SLOPES = ["1/16", "1/8", "1/4", "1/2"]; // shallowest -> steepest
const SIZE_RANK = { 2: 0, 2.5: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 6, 10: 7, 12: 8, 15: 9 };

const sizeFor = (roof_area, drain_slope, pipe_material) =>
  computeRoofDrainSizing({ roof_area, rainfall_rate: 4, drain_slope, pipe_material, code_edition: "2027" });

// Storm flows from ~60 gpm to ~8000 gpm (roof area at 4 in/hr).
const AREAS = [];
for (let a = 1500; a <= 190000; a += 2500) AREAS.push(a);

test("IPC roof-drain tables: pipe-size monotonicity holds for every material and slope", () => {
  // The runtime _roofMonotonic guard errors if a capacity column is not strictly
  // increasing; a successful sizing for every combination pins that invariant.
  for (const m of MATERIALS) {
    for (const s of SLOPES) {
      const r = sizeFor(50000, s, m);
      assert.ok(!r.error, `${m} @ ${s}: ${r.error || "ok"}`);
      assert.ok(SIZE_RANK[r.horiz_in] !== undefined, `${m} @ ${s} -> known size ${r.horiz_in}`);
    }
  }
});

test("IPC roof-drain tables: selected drain shrinks with steeper slope and smoother pipe", () => {
  for (const area of AREAS) {
    // (2) For each material, the drain is non-increasing as the slope steepens.
    for (const m of MATERIALS) {
      const ranks = SLOPES.map((s) => SIZE_RANK[sizeFor(area, s, m).horiz_in]);
      for (let i = 1; i < ranks.length; i++) {
        assert.ok(ranks[i] <= ranks[i - 1], `${m} area ${area}: slope ${SLOPES[i]} drain larger than ${SLOPES[i - 1]}`);
      }
    }
    // (3) For each slope, the drain is non-decreasing from PVC to aged cast iron.
    for (const s of SLOPES) {
      const ranks = MATERIALS.map((m) => SIZE_RANK[sizeFor(area, s, m).horiz_in]);
      for (let i = 1; i < ranks.length; i++) {
        assert.ok(ranks[i] >= ranks[i - 1], `slope ${s} area ${area}: ${MATERIALS[i]} drain smaller than ${MATERIALS[i - 1]}`);
      }
    }
  }
});
