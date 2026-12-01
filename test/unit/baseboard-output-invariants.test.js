// Baseboard heat-output curves: structural invariants (calc-hvac.js).
//
// BASEBOARD_OUTPUT holds { water_F, btu_per_ft } rating points for hydronic
// baseboard, by model. The mutation screen (docs/table-mutation-screen.md)
// flagged most of its values as held by no test (and a shifted-curve defect was
// fixed here in 2026-09). The exact BTU figures come from the manufacturer
// rating chart, but hotter water always means more output, so for each model
// the output strictly increases with water temperature. Pinning that shape
// catches a transcription error (a dip, or a shifted curve) without claiming
// the absolute BTU/ft values.

import { test } from "node:test";
import assert from "node:assert/strict";

import { BASEBOARD_OUTPUT } from "../../calc-hvac.js";

test("BASEBOARD_OUTPUT: output rises strictly with water temperature for every model", () => {
  const models = Object.keys(BASEBOARD_OUTPUT);
  assert.ok(models.length >= 1, "needs >= 1 model");
  for (const model of models) {
    const points = BASEBOARD_OUTPUT[model].points;
    assert.ok(Array.isArray(points) && points.length >= 2, `${model}: needs >= 2 points`);
    for (let i = 0; i < points.length; i++) {
      assert.ok(points[i].btu_per_ft > 0, `${model}: output ${points[i].btu_per_ft} at ${points[i].water_F} F not positive`);
      if (i > 0) {
        assert.ok(points[i].water_F > points[i - 1].water_F, `${model}: water temperature not strictly increasing at ${points[i].water_F} F`);
        assert.ok(points[i].btu_per_ft > points[i - 1].btu_per_ft, `${model}: output does not rise from ${points[i - 1].water_F} F (${points[i - 1].btu_per_ft}) to ${points[i].water_F} F (${points[i].btu_per_ft})`);
      }
    }
  }
});
