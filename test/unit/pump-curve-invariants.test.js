// Pump characteristic curves: structural invariants (calc-plumbing.js).
//
// PUMP_CURVES holds { gpm, head_ft, eff } points for reference centrifugal
// pumps. The mutation screen (docs/table-mutation-screen.md) flagged most of
// its values as held by no test. These are composite reference curves (not a
// specific manufacturer), so the absolute figures are not independently
// verifiable, but a centrifugal pump's H-Q curve has a required shape:
//   1. flow (gpm) strictly increases along the curve;
//   2. head (head_ft) is non-increasing -- head falls as flow rises;
//   3. efficiency is a fraction in [0, 1] (it peaks at the best-efficiency
//      point, so it is bounded but not monotonic).
// Pinning the shape catches a transcription error that makes flow non-monotonic,
// makes the head rise with flow, or puts efficiency out of range; it does not
// claim the absolute head/efficiency values are correct.

import { test } from "node:test";
import assert from "node:assert/strict";

import { PUMP_CURVES } from "../../calc-plumbing.js";

test("PUMP_CURVES: every curve rises in flow, falls in head, and keeps efficiency in [0,1]", () => {
  let curves = 0;
  for (const [key, curve] of Object.entries(PUMP_CURVES)) {
    const p = curve.points;
    curves += 1;
    assert.ok(Array.isArray(p) && p.length >= 2, `${key}: needs >= 2 points`);
    for (let i = 0; i < p.length; i++) {
      assert.ok(p[i].eff >= 0 && p[i].eff <= 1, `${key}: efficiency ${p[i].eff} out of [0,1] at gpm ${p[i].gpm}`);
      if (i > 0) {
        assert.ok(p[i].gpm > p[i - 1].gpm, `${key}: flow not strictly increasing at gpm ${p[i].gpm}`);
        assert.ok(p[i].head_ft <= p[i - 1].head_ft, `${key}: head rises with flow at gpm ${p[i].gpm} (${p[i - 1].head_ft} -> ${p[i].head_ft} ft)`);
      }
    }
  }
  assert.ok(curves >= 2, `expected at least 2 pump curves, saw ${curves}`);
});
