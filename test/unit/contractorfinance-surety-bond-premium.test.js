// Surety bond premium on a tiered (sliding-scale) rate: value-pin (calc-contractorfinance.js).
//
// computeSuretyBondPremium: the premium is charged per $1,000 of contract value in bands - a common
//   schedule is $25/thousand on the first $100,000, $15 on the next $400,000, and $10 above $500,000 -
//   so the effective rate falls as the cheaper top band dominates. Authored from the standard
//   sliding-scale schedule, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSuretyBondPremium as compute } from "../../calc-contractorfinance.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$1,000,000 contract sums all three bands to $13,500", () => {
  const r = compute({ contract_usd: 1000000 });
  assert.ok(near(r.band1, 2500), "100k/1000 * 25");
  assert.ok(near(r.band2, 6000), "400k/1000 * 15");
  assert.ok(near(r.band3, 5000), "500k/1000 * 10");
  assert.ok(near(r.premium_usd, 13500), "2500 + 6000 + 5000");
  assert.ok(near(r.effective_rate, 0.0135), "13500 / 1000000");
});

test("a small contract pays only the first (dearest) band", () => {
  const r = compute({ contract_usd: 50000 });
  assert.ok(near(r.band1, 1250), "50k/1000 * 25");
  assert.ok(near(r.band2, 0));
  assert.ok(near(r.band3, 0));
  assert.ok(near(r.premium_usd, 1250));
  assert.ok(near(r.effective_rate, 0.025), "higher than the large-contract rate");
});
