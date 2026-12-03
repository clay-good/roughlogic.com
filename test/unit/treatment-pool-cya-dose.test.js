// Pool cyanuric-acid (stabilizer) dose / dilution: value-pin (calc-treatment.js).
//
// computePoolCyaDose: to raise CYA, lb = 0.81 x (gallons/10,000) x (delta/10) (0.81 lb per 10,000 gal
//   raises CYA ~10 ppm), oz = lb x 16; CYA cannot be lowered chemically, so to reduce it the fraction
//   to drain = 1 - target/current and drain gallons = fraction x gallons. Only the generic sweeps drove
//   it. The per-10,000-gal dosing and the dilution fraction are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePoolCyaDose } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Raise 20 -> 50 ppm in 10,000 gal needs 2.43 lb CYA (38.88 oz)", () => {
  const r = computePoolCyaDose({ gallons: 10000, current_cya_ppm: 20, target_cya_ppm: 50 });
  assert.equal(r.action, "raise");
  assert.equal(r.delta_ppm, 30);
  assert.ok(near(r.cya_lb, 0.81 * (10000 / 10000) * (30 / 10)), "0.81 lb / 10k gal / 10 ppm");
  assert.equal(r.cya_lb, 2.43);
  assert.ok(near(r.cya_oz, 2.43 * 16), "oz = lb x 16");
});

test("Lower 100 -> 50 ppm can only be a 50% drain", () => {
  const r = computePoolCyaDose({ gallons: 10000, current_cya_ppm: 100, target_cya_ppm: 50 });
  assert.equal(r.action, "dilute");
  assert.ok(near(r.drain_fraction, 1 - 50 / 100), "fraction = 1 - target/current");
  assert.equal(r.drain_gallons, 5000);
  assert.equal(r.cya_lb, null);
});

test("Guards: cannot dilute from zero; negative readings and zero volume refused", () => {
  assert.ok(computePoolCyaDose({ gallons: 10000, current_cya_ppm: 0, target_cya_ppm: -0 }).action !== "dilute", "no dilute from zero");
  assert.ok(computePoolCyaDose({ gallons: 0, current_cya_ppm: 20, target_cya_ppm: 50 }).error, "zero volume refused");
  assert.ok(computePoolCyaDose({ gallons: 10000, current_cya_ppm: -1, target_cya_ppm: 50 }).error, "negative reading refused");
});
