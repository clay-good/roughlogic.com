// Master-key system capacity (two-step progression): value-pin (calc-doorhardware.js).
//
// computeMasterKeyCapacity: the theoretical bitting count is depths^positions. A two-step progression uses every
//   other depth at a mastered position and the master claims one of them, so usable depths per mastered position
//   = ceil(depths/2) - 1; change keys available = that ^ mastered positions (10 depths, 6 positions -> the
//   textbook 4^6 = 4,096). Expected values authored from the published method, not read from the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMasterKeyCapacity as compute } from "../../calc-doorhardware.js";

test("10 depths over 6 positions gives the textbook 4^6 = 4,096 change keys", () => {
  const r = compute({ cut_positions: 6, usable_depths: 10, mastered_positions: 6, alternative_mastered_positions: 5, change_keys_required: 2000 });
  assert.equal(r.theoretical_total, Math.pow(10, 6), "headline count 1,000,000");
  assert.equal(r.per_mastered_position, 4, "ceil(10/2) - 1 = 4 per mastered position");
  assert.equal(r.change_keys_available, Math.pow(4, 6), "4^6 = 4,096, not 5^6");
  assert.equal(r.alternative_change_keys, Math.pow(4, 5), "one fewer mastered position");
  assert.equal(r.sufficient, true, "4,096 covers the 2,000 required");
});

test("an odd depth count splits unevenly; the master sits in the larger parity group", () => {
  const r = compute({ cut_positions: 6, usable_depths: 7, mastered_positions: 6, alternative_mastered_positions: 5, change_keys_required: 100 });
  assert.equal(r.per_mastered_position, 3, "ceil(7/2) - 1 = 3");
  assert.equal(r.change_keys_available, Math.pow(3, 6), "3^6 = 729");
});

test("a requirement using most of the capacity is flagged as tight", () => {
  const r = compute({ cut_positions: 6, usable_depths: 10, mastered_positions: 6, alternative_mastered_positions: 5, change_keys_required: 4000 });
  assert.equal(r.sufficient, true);
  assert.equal(r.tight, true, "4,000 of 4,096 is over 75% utilisation");
});
