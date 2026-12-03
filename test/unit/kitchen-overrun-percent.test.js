// Frozen-dessert overrun: value-pin (calc-kitchen.js).
//
// computeOverrunPercent: from the weight of equal volumes of mix and finished product, overrun % =
//   (mix - finished)/finished x 100 (the air whipped in), air % = (mix - finished)/mix x 100; FDA ice
//   cream must weigh at least 4.5 lb/gal. Only the generic sweeps drove it. The overrun and air ratios
//   and the 4.5 lb/gal floor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOverrunPercent } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("9 lb mix, 6 lb finished -> 50% overrun, ~33% air, meets FDA", () => {
  const r = computeOverrunPercent({ mix_weight_lb: 9, finished_weight_lb: 6 });
  assert.ok(near(r.overrun_pct, (9 - 6) / 6 * 100), "(mix - finished)/finished");
  assert.equal(r.overrun_pct, 50);
  assert.ok(near(r.air_pct, (9 - 6) / 9 * 100), "(mix - finished)/mix");
  assert.equal(r.meets_fda, true, "6 >= 4.5 lb/gal");
  assert.equal(r.band, "standard ice cream", "35-80% band");
});

test("Dense product lands in the gelato/premium band; lighter fails FDA", () => {
  assert.equal(computeOverrunPercent({ mix_weight_lb: 9, finished_weight_lb: 7 }).band, "gelato / premium (dense)");
  assert.equal(computeOverrunPercent({ mix_weight_lb: 9, finished_weight_lb: 4 }).meets_fda, false);
});

test("Guards: mix must weigh more than finished; non-positive weights", () => {
  assert.ok(computeOverrunPercent({ mix_weight_lb: 6, finished_weight_lb: 9 }).error, "mix lighter refused");
  assert.ok(computeOverrunPercent({ mix_weight_lb: 0, finished_weight_lb: 6 }).error, "zero mix refused");
});
