// Air-filter pressure-drop table: structural invariants (calc-hvacsystems.js).
//
// FILTER_DP_TABLE holds the clean and final (dirty) pressure drop for each air-
// filter rating. The mutation screen (docs/table-mutation-screen.md) found most
// of its values held by no test. The exact drops come from filter data, but two
// relationships are required: a loaded filter drops more than a clean one
// (final > clean), and a finer filter (higher MERV, up to HEPA) is more
// resistant than a coarser one. Pinning those catches a transcription error
// without claiming the absolute pressure drops.
//
// The object is declared from coarsest (MERV 8) to finest (HEPA), so its key
// order is the increasing-filtration order.

import { test } from "node:test";
import assert from "node:assert/strict";

import { FILTER_DP_TABLE } from "../../calc-hvacsystems.js";

test("FILTER_DP_TABLE: final drop exceeds clean, and resistance rises with filtration", () => {
  const order = Object.keys(FILTER_DP_TABLE);
  assert.ok(order.length >= 2, "needs >= 2 filters");
  let prev = null;
  for (const k of order) {
    const e = FILTER_DP_TABLE[k];
    assert.ok(e.clean_dp > 0 && e.final_dp > 0, `${k}: pressure drops must be positive`);
    assert.ok(e.final_dp > e.clean_dp, `${k}: final drop ${e.final_dp} not greater than clean ${e.clean_dp}`);
    if (prev !== null) {
      assert.ok(e.clean_dp >= prev.clean_dp, `${k}: clean drop falls below the coarser filter`);
      assert.ok(e.final_dp >= prev.final_dp, `${k}: final drop falls below the coarser filter`);
    }
    prev = e;
  }
});
