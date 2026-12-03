// Chain/lever hoist hand pull and chain travel (mechanical advantage): value-pin (calc-rigging.js).
//
// computeChainLeverHoist: hand pull = load / (mechanical_advantage x efficiency); hand-chain travel =
//   lift x mechanical_advantage (energy conservation: the hand moves MA times as far). A load over the
//   rated WLL fails. Only the generic sweeps drove it. Both relations are authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChainLeverHoist } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2000 lb, MA 30, 0.85 eff, 10 ft lift -> 78.4 lb pull, 300 ft chain, pass under 3000 WLL", () => {
  const r = computeChainLeverHoist({ load_lb: 2000, rated_wll_lb: 3000, mech_adv: 30, efficiency: 0.85, lift_ft: 10 });
  assert.ok(near(r.hand_pull_lb, 2000 / (30 * 0.85)), "hand pull = load / (MA x efficiency)");
  assert.ok(near(r.hand_pull_lb, 78.43137254901961));
  assert.ok(near(r.hand_chain_travel_ft, 10 * 30), "chain travel = lift x MA");
  assert.equal(r.hand_chain_travel_ft, 300);
  assert.equal(r.pass, true, "2000 is under the 3000 lb WLL");
});

test("Lower efficiency means a harder pull; a frictionless hoist would be load/MA", () => {
  const real = computeChainLeverHoist({ load_lb: 2000, rated_wll_lb: 3000, mech_adv: 30, efficiency: 0.85, lift_ft: 10 });
  const ideal = computeChainLeverHoist({ load_lb: 2000, rated_wll_lb: 3000, mech_adv: 30, efficiency: 1.0, lift_ft: 10 });
  assert.ok(real.hand_pull_lb > ideal.hand_pull_lb, "friction raises the required pull");
  assert.ok(near(ideal.hand_pull_lb, 2000 / 30), "ideal pull = load / MA");
});

test("A load over the rated WLL fails regardless of the leverage available", () => {
  const r = computeChainLeverHoist({ load_lb: 4000, rated_wll_lb: 3000, mech_adv: 30, efficiency: 0.85, lift_ft: 10 });
  assert.equal(r.pass, false);
  assert.match(r.verdict, /over the rated WLL/);
});

test("Guards: non-positive load/WLL/MA, efficiency outside (0,1], negative lift", () => {
  assert.ok(computeChainLeverHoist({ load_lb: 0, rated_wll_lb: 3000, mech_adv: 30 }).error, "zero load refused");
  assert.ok(computeChainLeverHoist({ load_lb: 2000, rated_wll_lb: 3000, mech_adv: 0 }).error, "zero MA refused");
  assert.ok(computeChainLeverHoist({ load_lb: 2000, rated_wll_lb: 3000, mech_adv: 30, efficiency: 85 }).error, "efficiency of 85 (percent) refused");
  assert.ok(computeChainLeverHoist({ load_lb: 2000, rated_wll_lb: 3000, mech_adv: 30, efficiency: 0.85, lift_ft: -1 }).error, "negative lift refused");
});
