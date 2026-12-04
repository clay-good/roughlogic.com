// IICRC S520 mold conditions: value-pin (calc-restoration.js).
//
// computeMoldConditions: the three IICRC S520 conditions -- Condition 1 (normal fungal ecology, the goal state),
//   Condition 2 (settled spores dispersed from a Condition 3 area, no actual growth), Condition 3 (actual mold
//   growth). Remediation returns Condition 2 and 3 areas to Condition 1. Expected content authored from the
//   published S520 definitions, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMoldConditions as compute } from "../../calc-restoration.js";

test("the three S520 conditions in order, with remediation returning to Condition 1", () => {
  const r = compute();
  assert.equal(r.conditions.length, 3, "exactly three conditions");
  assert.match(r.conditions[0].name, /Condition 1/);
  assert.match(r.conditions[0].summary, /normal fungal ecology/, "Condition 1 is the normal/goal state");
  assert.match(r.conditions[1].name, /Condition 2/);
  assert.match(r.conditions[1].summary, /settled spores/, "Condition 2 is settled spores, no growth");
  assert.match(r.conditions[2].name, /Condition 3/);
  assert.match(r.conditions[2].summary, /actual mold growth/, "Condition 3 is actual growth");
  assert.match(r.goal, /return Condition 2 and Condition 3 areas to Condition 1/, "the remediation goal");
});
