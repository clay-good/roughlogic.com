// Sling D/d efficiency curve: structural invariants (calc-rigging.js).
//
// DD_CURVE gives the strength efficiency of a sling bent around a pin or load
// by the D/d ratio (bend diameter / rope diameter). The mutation screen
// (docs/table-mutation-screen.md) found most of its values held by no test. The
// exact efficiencies come from wire-rope/sling references, but the shape is
// required: efficiency is a fraction in [0, 1], and a gentler bend (larger D/d)
// never gives less efficiency. The table is internal; efficiency is exposed
// through computeSlingDdEfficiency. Pinning the monotonicity and the [0,1] bound
// catches a transcription error that makes a sharper bend more efficient, or an
// efficiency out of range, without verifying the absolute values.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSlingDdEfficiency } from "../../calc-rigging.js";

const RATIOS = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 10, 15, 20, 25, 40, 60];
const effAt = (ratio) => computeSlingDdEfficiency({ rated_wll_lb: 1000, bend_dia_in: ratio, sling_dia_in: 1 }).efficiency;

test("DD_CURVE: sling efficiency is a [0,1] fraction that never falls as the D/d ratio grows", () => {
  let prev = null;
  for (const r of RATIOS) {
    const e = effAt(r);
    assert.ok(e >= 0 && e <= 1, `D/d ${r}: efficiency ${e} out of [0,1]`);
    if (prev !== null) assert.ok(e >= prev, `D/d ${r}: efficiency falls (${prev} -> ${e})`);
    prev = e;
  }
});
