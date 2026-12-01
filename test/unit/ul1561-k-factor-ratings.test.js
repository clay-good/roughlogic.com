// UL 1561 / IEEE C57.110 K-factor transformer ratings: value hold.
//
// _K_RATINGS (calc-powerquality.js) is the ladder of standard K-rated dry-type
// transformer ratings used to recommend a unit for a given harmonic K-factor.
// The mutation screen (docs/table-mutation-screen.md) found 4 of its 7 values
// held by no test. The standard UL 1561 K-ratings are 1, 4, 9, 13, 20, 30, 40
// (and 50); this tile covers through K-40. A wrong rung recommends an under-
// rated transformer that overheats on harmonic load.
//
// The table is internal, so each rung is driven through the public
// computeTransformerKFactor, which rounds the computed K-factor UP to the next
// standard rating. The expected ladder is authored from the standard, not the
// code: a test echoing the code's numbers would verify nothing
// (docs/table-mutation-screen.md).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTransformerKFactor } from "../../calc-powerquality.js";

// Standard UL 1561 K-ratings carried by the tile (through K-40).
const UL_1561_K = [1, 4, 9, 13, 20, 30, 40];

// K-factor = sum(Ih^2 * h^2) / sum(Ih^2). With fundamental 1.0 per unit and a
// single harmonic of order h at per-unit magnitude x, K = (1 + h^2 x^2)/(1 + x^2),
// so x = sqrt((K - 1)/(h^2 - K)) places the K-factor exactly at K. Order 13
// (h^2 = 169) reaches every target up to 40.
const kFactorAt = (targetK) => {
  if (targetK <= 1) return computeTransformerKFactor({ i1: 1 });
  const x = Math.sqrt((targetK - 1) / (169 - targetK));
  return computeTransformerKFactor({ i1: 1, i13: x });
};

test("UL 1561: the K-factor rounds up to the right standard K-rating at every rung", () => {
  UL_1561_K.forEach((rung, i) => {
    const prev = i > 0 ? UL_1561_K[i - 1] : 0;
    const mid = i === 0 ? 1 : (prev + rung) / 2; // mid-gap -> unique round-up to rung
    assert.equal(kFactorAt(mid).recommended_k_rating, rung, `mid-gap below K-${rung}`);
    if (i > 0) assert.equal(kFactorAt(rung).recommended_k_rating, rung, `at K-${rung}`);
  });
});

test("UL 1561: the K-rating ladder strictly increases", () => {
  let prev = 0;
  for (const r of UL_1561_K) {
    assert.ok(r > prev, `K-${r} not greater than the rung below (K-${prev})`);
    prev = r;
  }
});
