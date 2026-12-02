// IRC Table M1505.4.4(1) minimum local exhaust rates: value hold (calc-hvacservice.js).
//
// _BEF_MIN holds the code-floor exhaust airflow (cfm) for a bathroom and a
// kitchen, each as intermittent and continuous operation. The mutation screen
// (docs/table-mutation-screen.md) found 3 of 4 numbers held by no test. These are
// the ventilation code floor; too low leaves the room under-exhausted (moisture,
// contaminants).
//
// The expected values are authored from IRC Table M1505.4.4(1) "Minimum Required
// Local Exhaust Rates" (also the figures the tool's own advice text cites), not
// copied from the code: bathroom 50 cfm intermittent / 20 cfm continuous; kitchen
// 100 cfm intermittent / 25 cfm continuous. (Bathroom 50/20 and kitchen 100 agree
// with ASHRAE 62.2 Table 5.1; the kitchen continuous 25 cfm is the IRC figure,
// where ASHRAE 62.2 instead requires 5 kitchen air changes per hour.)
//
// The table is internal; computeBathExhaustFanSizing exposes the selected floor
// as code_min_cfm for the given room_type + operation.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBathExhaustFanSizing } from "../../calc-hvacservice.js";

const codeMin = (room_type, operation) =>
  computeBathExhaustFanSizing({ room_type, operation, length_ft: 5, width_ft: 5, ceiling_ft: 8 }).code_min_cfm;

// IRC Table M1505.4.4(1).
const IRC_MIN = {
  bathroom: { intermittent: 50, continuous: 20 },
  kitchen: { intermittent: 100, continuous: 25 },
};

test("IRC M1505.4.4(1): local exhaust minimums match the code table", () => {
  for (const [room, ops] of Object.entries(IRC_MIN)) {
    for (const [op, cfm] of Object.entries(ops)) {
      assert.equal(codeMin(room, op), cfm, `${room} ${op}`);
    }
  }
});

test("IRC M1505.4.4(1): intermittent floor exceeds continuous, and a kitchen exceeds a bathroom", () => {
  for (const room of ["bathroom", "kitchen"]) {
    assert.ok(codeMin(room, "intermittent") > codeMin(room, "continuous"), `${room} intermittent > continuous`);
  }
  assert.ok(codeMin("kitchen", "intermittent") > codeMin("bathroom", "intermittent"), "kitchen > bathroom (intermittent)");
  assert.ok(codeMin("kitchen", "continuous") > codeMin("bathroom", "continuous"), "kitchen > bathroom (continuous)");
});
