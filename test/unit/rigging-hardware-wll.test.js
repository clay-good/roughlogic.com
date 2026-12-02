// Stage rigging-hardware working load limits: value + consistency hold (calc-stage.js).
//
// RIGGING_HARDWARE holds the working load limit (WLL, lb) of each rigging item,
// used to check stage loads against the hardware rating. The mutation screen
// (docs/table-mutation-screen.md) found 3 of its 5 numbers held by no test. An
// over-stated WLL is a life-safety defect -- the 3/4 in shackle was itself wrong
// (10,000 lb, 5% over) until a 2026-09-25 fix to 9,500 lb, so this guards against
// that regression.
//
// The expected WLLs are authored from the ratings, not copied from the code: a
// 3/4 in screw-pin shackle is 4-3/4 t = 9,500 lb (Crosby G-209 / ASME B30.26),
// and the metric-tonne hoist/span items convert at ~2,200 lb per tonne. The
// table is exported.

import { test } from "node:test";
import assert from "node:assert/strict";

import { RIGGING_HARDWARE as R } from "../../calc-stage.js";

test("rigging WLLs match the hardware ratings", () => {
  assert.equal(R.shackle_3_4_5T.wll_lb, 9500); // Crosby G-209, 4-3/4 t -- NOT 10,000
  assert.equal(R.sling_5_8_steel.wll_lb, 6700);
  assert.equal(R.span_set_2T.wll_lb, 4400);
  assert.equal(R.hoist_chain_1T.wll_lb, 2200);
  assert.equal(R.hoist_chain_2T.wll_lb, 4400);
});

test("rigging WLLs are internally consistent across the tonne ratings", () => {
  // A 2-tonne hoist is twice a 1-tonne hoist, and matches the 2-tonne span set.
  assert.equal(R.hoist_chain_2T.wll_lb, 2 * R.hoist_chain_1T.wll_lb, "2T hoist = 2x 1T hoist");
  assert.equal(R.hoist_chain_2T.wll_lb, R.span_set_2T.wll_lb, "2T hoist = 2T span set");
});

test("rigging WLLs are all positive, and the shackle stays at or below its 9,500 lb rating", () => {
  for (const [k, v] of Object.entries(R)) {
    assert.ok(v.wll_lb > 0, `${k}: WLL ${v.wll_lb} not positive`);
  }
  // Explicit upper guard against the old 10,000 lb over-rating creeping back.
  assert.ok(R.shackle_3_4_5T.wll_lb <= 9500, "3/4 in shackle must not exceed its 9,500 lb WLL");
});
