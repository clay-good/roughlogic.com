// spec-v2021 lime-rate, authored from the published extension examples, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeLimeRate } from "../../calc-farmproduction.js";

test("lime-rate: Cornell NRCCA and Mississippi State P3762 examples", () => {
  // Cornell PO 42: 1.5 tons/acre of 100% ENV with ENV 70.3 limestone = 2.1 tons/acre.
  assert.equal(Math.round(computeLimeRate({ rec_tons_per_acre: 1.5, neutralizing_value_pct: 70.3 }).product_tons_per_acre * 10) / 10, 2.1);
  // MSU P3762: 2 tons / 0.75 = 2.67; 2 tons / 0.66 = 3.03.
  assert.equal(Math.round(computeLimeRate({ rec_tons_per_acre: 2, neutralizing_value_pct: 75 }).product_tons_per_acre * 100) / 100, 2.67);
  assert.equal(Math.round(computeLimeRate({ rec_tons_per_acre: 2, neutralizing_value_pct: 66 }).product_tons_per_acre * 100) / 100, 3.03);
});

test("lime-rate: the neutralizing value spread equals the recommendation", () => {
  // 1 ton/acre is 2,000 lb over 43,560 sq ft = 45.91 lb per 1,000 sq ft.
  for (const [R, V, A] of [[1, 100, 43560], [2, 80, 5000], [3.5, 92, 12000], [0.5, 109, 800]]) {
    const r = computeLimeRate({ rec_tons_per_acre: R, neutralizing_value_pct: V, area_ft2: A });
    const neutralizingLb = r.product_lb * V / 100;
    assert.ok(Math.abs(neutralizingLb - R * 2000 * A / 43560) < 1e-6, `${R} ${V} ${A}`);
  }
  // A full acre of a 100% product at 1 ton/acre is 2,000 lb, forty 50-lb bags exactly.
  const acre = computeLimeRate({ rec_tons_per_acre: 1, neutralizing_value_pct: 100, area_ft2: 43560 });
  assert.ok(Math.abs(acre.product_lb - 2000) < 1e-9);
  assert.equal(acre.bags, 40);
});
