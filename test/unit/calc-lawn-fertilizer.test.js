// spec-v1995 lawn fertilizer, checked against the published examples and by
// an independent route: the nitrogen actually spread must equal the rate asked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeLawnFertilizerRate } from "../../calc-farmproduction.js";

test("lawn-fertilizer-rate: Penn State and UF/IFAS examples", () => {
  const psu = computeLawnFertilizerRate({ area_ft2: 30000, n_lb_per_1000: 1, n_pct: 26, p_pct: 5, k_pct: 10, bag_weight_lb: 50 });
  assert.equal(Math.round(psu.product_lb_per_1000 * 10) / 10, 3.8);
  assert.equal(Math.round(psu.p2o5_lb_per_1000 * 100) / 100, 0.19);
  assert.equal(Math.round(psu.bags_exact * 10) / 10, 2.3);
  // Penn State's per-acre step: 0.75 lb N from 16-8-8 is about 205 lb/acre (they round 4.7 first).
  const acre = computeLawnFertilizerRate({ area_ft2: 43560, n_lb_per_1000: 0.75, n_pct: 16 });
  assert.ok(Math.abs(acre.product_lb_per_acre - 204.19) < 0.01 && Math.abs(acre.product_lb - acre.product_lb_per_acre) < 1e-9);
  assert.equal(computeLawnFertilizerRate({ area_ft2: 5000, n_lb_per_1000: 1, n_pct: 16, k_pct: 8 }).product_lb, 31.25);
});

test("lawn-fertilizer-rate: the nitrogen spread is the nitrogen asked for", () => {
  for (const [A, N, n] of [[1000, 1, 46], [5000, 0.5, 10], [12345, 0.75, 32], [800, 2, 21]]) {
    const r = computeLawnFertilizerRate({ area_ft2: A, n_lb_per_1000: N, n_pct: n });
    assert.ok(Math.abs(r.product_lb * n / 100 - N * A / 1000) < 1e-9, `${A} ${N} ${n}`);
    assert.equal(r.high_rate, N > 1);
  }
});

// spec-v2008 lawn-seed-rate, authored from the extension rates, not the code.
import { computeLawnSeedRate } from "../../calc-farmproduction.js";
test("lawn-seed-rate: new lawn, overseed at half rate, per acre, bags", () => {
  // 5,000 sq ft of tall fescue at 7 lb per 1,000 sq ft: 5 x 7 = 35 lb, seven 5-lb bags.
  const r = computeLawnSeedRate({ area_ft2: 5000, seed_lb_per_1000: 7, rate_pct: 100, bag_weight_lb: 5 });
  assert.equal(r.seed_lb, 35);
  assert.equal(r.bags, 7);
  assert.ok(Math.abs(r.seed_lb_per_acre - 7 * 43.56) < 1e-9);
  // Overseeding 8,000 sq ft of bluegrass (2 lb) at half rate: 8 x 1 = 8 lb.
  assert.equal(computeLawnSeedRate({ area_ft2: 8000, seed_lb_per_1000: 2, rate_pct: 50 }).seed_lb, 8);
  // An exact bag count does not round up: 25 lb in 5-lb bags is 5.
  assert.equal(computeLawnSeedRate({ area_ft2: 5000, seed_lb_per_1000: 5, bag_weight_lb: 5 }).bags, 5);
  for (const bad of [{ area_ft2: 0 }, { seed_lb_per_1000: 0 }, { seed_lb_per_1000: 21 }, { rate_pct: 0 }, { rate_pct: 101 }, { bag_weight_lb: 0 }]) {
    assert.ok("error" in computeLawnSeedRate(bad), JSON.stringify(bad));
  }
});
