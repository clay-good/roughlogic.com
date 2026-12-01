// Pool chlorine product strengths: value hold (calc-water.js).
//
// POOL_CHLORINE_TYPES holds the available-chlorine fraction of each dosing
// product, used to turn a target free-chlorine ppm into a product weight. The
// mutation screen (docs/table-mutation-screen.md) found 2 of its 3 numbers held
// by no test. A wrong strength mis-doses the pool.
//
// The expected strengths are authored from the standard product chemistry, not
// copied from the code: calcium hypochlorite 65%, trichlor 90%, liquid bleach
// (sodium hypochlorite) 12.5% available chlorine. The table is exported, so the
// fractions are asserted directly; a behavioral check ties them to the dose.

import { test } from "node:test";
import assert from "node:assert/strict";

import { POOL_CHLORINE_TYPES, computePoolTurnover } from "../../calc-water.js";

test("pool chlorine strengths match the standard product chemistry", () => {
  assert.equal(POOL_CHLORINE_TYPES.cal_hypo.frac, 0.65);
  assert.equal(POOL_CHLORINE_TYPES.trichlor.frac, 0.9);
  assert.equal(POOL_CHLORINE_TYPES.liquid_bleach.frac, 0.125);
});

test("pool chlorine: every strength is a fraction in (0, 1], ordered trichlor > cal hypo > bleach", () => {
  for (const [k, v] of Object.entries(POOL_CHLORINE_TYPES)) {
    assert.ok(v.frac > 0 && v.frac <= 1, `${k}: frac ${v.frac} outside (0, 1]`);
  }
  assert.ok(POOL_CHLORINE_TYPES.trichlor.frac > POOL_CHLORINE_TYPES.cal_hypo.frac, "trichlor stronger than cal hypo");
  assert.ok(POOL_CHLORINE_TYPES.cal_hypo.frac > POOL_CHLORINE_TYPES.liquid_bleach.frac, "cal hypo stronger than bleach");
});

test("pool chlorine: a stronger dry product needs less weight for the same dose", () => {
  const dose = (chlorine_type) => computePoolTurnover({
    pool_volume_gal: 20000, turnover_hr: 8, chlorine_ppm: 2, chlorine_type,
  }).chlorine_product_lb;
  // Dry products: product lb = pure lb / frac, so the higher-strength trichlor
  // takes fewer pounds than cal hypo for the same free-chlorine target.
  assert.ok(dose("trichlor") < dose("cal_hypo"), "trichlor should need fewer pounds than cal hypo");
});
