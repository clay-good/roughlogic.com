// Wire-rope sling D/d bend-efficiency curve: shape + anchor hold (calc-rescue.js).
//
// _V27_DD_EFFICIENCY maps the D/d ratio (the diameter the sling bends around over
// the rope diameter) to the rope's retained strength. The mutation screen
// (docs/table-mutation-screen.md) found 17 of 20 numbers held by no test. A curve
// that reads too high over-states the sling's capacity -- the exact defect fixed
// here in 2026-09, when it ran 5-9 points high from D/d 4 up and credited full
// strength at D/d 25, overstating capacity by ~10%.
//
// The interior values are the Wire Rope Users Manual figures (sources vary on the
// exact pairing, so they are not value-verified here). But the curve has a
// required shape that pins the regression class: efficiency strictly rises as the
// bend opens up, stays a fraction in (0, 1), is 0.50 at the tightest D/d of 1 (the
// universal low anchor), and never reaches full strength even at a large D/d.
// computeSlingAngle exposes the efficiency as dd_efficiency.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSlingAngle } from "../../calc-rescue.js";

const eff = (dd_ratio) => computeSlingAngle({ load_lb: 1000, sling_config: "vertical", dd_ratio }).dd_efficiency;

const DD_BREAKPOINTS = [1, 2, 4, 6, 8, 10, 15, 20, 25, 40];

test("sling D/d: efficiency strictly rises as the bend opens up, and stays in (0, 1)", () => {
  let prev = 0;
  for (const dd of DD_BREAKPOINTS) {
    const e = eff(dd);
    assert.ok(e > 0 && e < 1, `D/d ${dd}: efficiency ${e} not in (0, 1)`);
    assert.ok(e > prev, `D/d ${dd}: efficiency ${e} not above the tighter bend ${prev}`);
    prev = e;
  }
});

test("sling D/d: the tightest bend (D/d 1) retains 50%, the universal low anchor", () => {
  assert.equal(eff(1), 0.50);
});

test("sling D/d: the curve never credits full strength, even at a very large D/d", () => {
  // Past the top of the table the efficiency is capped, and it is still below 1.0:
  // a bent rope is never as strong as a straight one (the regression that was fixed).
  assert.ok(eff(40) < 1, `D/d 40 efficiency ${eff(40)} should be below 1`);
  assert.ok(eff(1000) < 1, `a very large D/d is still below full strength`);
  assert.ok(eff(1000) <= eff(40) + 1e-9, "beyond the table the efficiency is capped, not extrapolated above it");
});
