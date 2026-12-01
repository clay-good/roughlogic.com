// Rescue sling D/d efficiency curve: structural invariants (calc-rescue.js).
//
// _V27_DD_EFFICIENCY gives the sling strength efficiency by D/d ratio for the
// rope-rescue sling-angle tool. The mutation screen
// (docs/table-mutation-screen.md) found most of its values held by no test. As
// with the rigging D/d curve, efficiency is a fraction in [0, 1], and a gentler
// bend (larger D/d) never gives less efficiency. The table is internal; the
// efficiency is exposed through computeSlingAngle (dd_efficiency). Pinning the
// monotonicity and the [0,1] bound catches a transcription error without
// verifying the absolute values.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSlingAngle } from "../../calc-rescue.js";

const RATIOS = [1, 2, 4, 6, 8, 10, 15, 20, 25, 40, 60];
const effAt = (dd_ratio) =>
  computeSlingAngle({ load_lb: 1000, sling_config: "vertical", n_legs: 2, dd_ratio, sling_rated_capacity_lb: 5000 }).dd_efficiency;

test("_V27_DD_EFFICIENCY: sling efficiency is a [0,1] fraction that never falls as D/d grows", () => {
  let prev = null;
  for (const r of RATIOS) {
    const e = effAt(r);
    assert.ok(e >= 0 && e <= 1, `D/d ${r}: efficiency ${e} out of [0,1]`);
    if (prev !== null) assert.ok(e >= prev, `D/d ${r}: efficiency falls (${prev} -> ${e})`);
    prev = e;
  }
});
