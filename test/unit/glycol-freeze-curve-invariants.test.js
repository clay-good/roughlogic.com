// Glycol freeze-point curves: structural invariants (calc-plumbing.js).
//
// GLYCOL_FREEZE_CURVES gives the freeze point (deg F) of a water/glycol mix by
// glycol percentage, per glycol type. The mutation screen
// (docs/table-mutation-screen.md) found most of its values held by no test. The
// exact figures come from glycol manufacturer data, but the curve has a
// required shape over the sub-eutectic range the tables cover (0-60%): adding
// antifreeze only lowers the freeze point, so freeze_F strictly decreases as the
// percentage rises, and a 0% mix is just water at 32 deg F.

import { test } from "node:test";
import assert from "node:assert/strict";

import { GLYCOL_FREEZE_CURVES } from "../../calc-plumbing.js";

test("GLYCOL_FREEZE_CURVES: freeze point falls as glycol percent rises, from water at 32 F", () => {
  const types = Object.keys(GLYCOL_FREEZE_CURVES);
  assert.ok(types.length >= 1, "needs >= 1 glycol type");
  for (const t of types) {
    const curve = GLYCOL_FREEZE_CURVES[t];
    assert.ok(curve.length >= 2, `${t}: needs >= 2 points`);
    // A 0% mix is pure water (32 deg F).
    assert.equal(curve[0].percent, 0, `${t}: first point should be 0% glycol`);
    assert.equal(curve[0].freeze_F, 32, `${t}: 0% glycol should freeze at 32 F`);
    for (let i = 1; i < curve.length; i++) {
      assert.ok(curve[i].percent > curve[i - 1].percent, `${t}: percent not strictly increasing at ${curve[i].percent}%`);
      assert.ok(curve[i].freeze_F < curve[i - 1].freeze_F, `${t}: freeze point does not fall from ${curve[i - 1].percent}% (${curve[i - 1].freeze_F} F) to ${curve[i].percent}% (${curve[i].freeze_F} F)`);
    }
  }
});
