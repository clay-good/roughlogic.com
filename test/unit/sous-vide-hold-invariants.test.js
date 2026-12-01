// Sous-vide pasteurization hold table: structural invariants (calc-kitchen.js).
//
// SOUS_VIDE_HOLD_TABLE_F gives the pasteurization hold time (minutes) vs bath
// temperature for a target log reduction. The mutation screen
// (docs/table-mutation-screen.md) found most of its values held by no test. The
// exact times come from the published pasteurization tables, but the shape is a
// food-safety requirement: a hotter bath kills faster, so the required hold time
// never rises as the temperature rises, and is never negative. The table is
// internal; the hold time is exposed through computeSousVidePasteurization.
// Pinning that monotonicity catches a transcription error that would let a
// hotter bath demand a longer hold (undercooking risk) without verifying the
// absolute times.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSousVidePasteurization } from "../../calc-kitchen.js";

const TEMPS = [130, 131, 133, 135, 136, 138, 140, 142, 144, 145, 147, 149, 151, 153, 155, 157, 158];
const holdAt = (bath_temperature_F) =>
  computeSousVidePasteurization({ bath_temperature_F, food_category: "poultry", thickness_in: 1, initial_temperature_F: 40 }).hold_minutes;

test("SOUS_VIDE_HOLD_TABLE_F: pasteurization hold time never rises as the bath gets hotter", () => {
  let prev = null;
  for (const T of TEMPS) {
    const h = holdAt(T);
    assert.ok(typeof h === "number" && h >= 0, `hold time ${h} at ${T} F not a non-negative number`);
    if (prev !== null) assert.ok(h <= prev, `hold time rises from ${prev} to ${h} at ${T} F`);
    prev = h;
  }
});
