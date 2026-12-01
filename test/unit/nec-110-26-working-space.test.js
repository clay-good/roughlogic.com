// NEC Table 110.26(A)(1) working-space depths (calc-electrical.js).
//
// _WORKING_SPACE_DEPTH is the minimum clear working-space depth (feet) in front
// of electrical equipment, by nominal voltage to ground and condition. A
// mutation screen (docs/table-mutation-screen.md) found most values held by no
// test. An under-stated clearance tells someone to install equipment with too
// little working space -- a shock/arc hazard and a code violation.
//
// Values authored here from NEC Table 110.26(A)(1), not copied from the code.
// Condition 1 = exposed live parts on one side, no live/grounded on the other;
// Condition 2 = live on one side, grounded on the other; Condition 3 = live on
// both sides.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWorkingSpace11026 } from "../../calc-electrical.js";

// NEC Table 110.26(A)(1): voltage band -> { condition: depth_ft }.
const TABLE_110_26 = {
  "0-150 V": { 1: 3.0, 2: 3.0, 3: 3.0 },
  "151-600 V": { 1: 3.0, 2: 3.5, 3: 4.0 },
  "601-1000 V": { 1: 3.0, 2: 4.0, 3: 5.0 },
};

test("NEC Table 110.26(A)(1): computeWorkingSpace11026 pins every clearance", () => {
  for (const [nominal_v_to_ground, byCond] of Object.entries(TABLE_110_26)) {
    for (const [condition, depth] of Object.entries(byCond)) {
      const r = computeWorkingSpace11026({ nominal_v_to_ground, condition: Number(condition), equipment_width_in: 24 });
      assert.ok(!r.error, `${nominal_v_to_ground} cond ${condition}: ${r.error || "ok"}`);
      assert.equal(r.depth_ft, depth, `${nominal_v_to_ground} condition ${condition}`);
    }
  }
});
