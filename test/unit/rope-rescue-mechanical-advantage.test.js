// Rope-rescue mechanical-advantage rigs: value hold (calc-rescue.js).
//
// ROPE_RIGS maps a haul-system rig to its theoretical mechanical advantage (ma)
// and pulley count. The mutation screen (docs/table-mutation-screen.md) found 6 of
// 14 numbers held by no test. A wrong ma over-states the haul force available and
// under-states the anchor/rope load, a life-safety error in a rescue haul.
//
// The expected ma values are authored from the definition of mechanical advantage
// (an "N:1" simple system has ma = N), not copied from the code, and driven
// through computeRopeMA. A simple MA system of ma N has N strands supporting the
// load and N-1 pulleys, which the module's own actual_ma model encodes
// (actual_ma = sum of efficiency^k over pulleys+1 strands); at 100% efficiency
// actual_ma equals the theoretical ma.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRopeMA, ROPE_RIGS } from "../../calc-rescue.js";

test("rope MA: each N:1 simple rig reports a theoretical ma of N", () => {
  for (const rig of Object.keys(ROPE_RIGS)) {
    const m = rig.match(/^(\d+):1$/);
    if (!m) continue; // the compound names (T_method, piggyback) are checked below
    const n = Number(m[1]);
    const r = computeRopeMA({ rig, efficiency: 1, load_lb: 0 });
    assert.equal(r.theoretical_ma, n, `${rig} theoretical ma`);
  }
});

test("rope MA: ma = pulleys + 1 for every rig, and at 100% efficiency actual ma equals it", () => {
  for (const rig of Object.keys(ROPE_RIGS)) {
    const r = computeRopeMA({ rig, efficiency: 1, load_lb: 600 });
    assert.equal(r.theoretical_ma, r.pulleys + 1, `${rig}: ma = pulleys + 1`);
    assert.ok(Math.abs(r.actual_ma - r.theoretical_ma) < 1e-9, `${rig}: ideal actual ma = theoretical`);
  }
});

test("rope MA: friction lowers the actual advantage, so the haul force exceeds the ideal", () => {
  // A 4:1 at 90% per-pulley efficiency: actual ma < 4, so haul force > load/4.
  const r = computeRopeMA({ rig: "4:1", efficiency: 0.9, load_lb: 600 });
  assert.ok(r.actual_ma < r.theoretical_ma, "friction reduces actual ma");
  assert.ok(Math.abs(r.haul_force_lb - 600 / r.actual_ma) < 1e-9, "haul force = load / actual ma");
  assert.ok(r.haul_force_lb > 600 / r.theoretical_ma, "real haul force exceeds the ideal");
  // More advantage means less haul force for the same load (ideal case).
  const ideal = (rig) => computeRopeMA({ rig, efficiency: 1, load_lb: 600 }).haul_force_lb;
  assert.ok(ideal("5:1") < ideal("3:1"), "a 5:1 needs less haul force than a 3:1");
});
