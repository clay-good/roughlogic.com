// Pool calcium-hardness dose: value-pin (calc-treatment.js).
//
// computePoolCalciumHardnessDose: calcium chloride lb = ppm x gallons x 8.34e-6 x (CaCl2/CaCO3 molar
//   ratio 110.98/100.09) / (purity fraction); oz = lb x 16. The molar step converts a CaCO3-basis
//   hardness rise to the mass of CaCl2 to add. Only the generic sweeps drove it. The 8.34e-6 lb-per-
//   ppm-gallon, the molar ratio, and the purity divisor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePoolCalciumHardnessDose } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("+20 ppm in 20,000 gal of 77% CaCl2 -> ~4.80 lb (76.9 oz)", () => {
  const r = computePoolCalciumHardnessDose({ gallons: 20000, ppm_increase: 20, product_purity_pct: 77 });
  const expect = 20 * 20000 * 8.34e-6 * (110.98 / 100.09) / 0.77;
  assert.ok(near(r.calcium_chloride_lb, expect), "ppm x gal x 8.34e-6 x molar / purity");
  assert.ok(r.calcium_chloride_lb > 4.79 && r.calcium_chloride_lb < 4.81, "~4.80 lb");
  assert.ok(near(r.calcium_chloride_oz, expect * 16), "oz = lb x 16");
});

test("Lower purity product needs proportionally more; dose scales with ppm and volume", () => {
  const full = computePoolCalciumHardnessDose({ gallons: 20000, ppm_increase: 20, product_purity_pct: 100 });
  const half = computePoolCalciumHardnessDose({ gallons: 20000, ppm_increase: 20, product_purity_pct: 50 });
  assert.ok(near(half.calcium_chloride_lb, full.calcium_chloride_lb * 2), "halving purity doubles mass");
  const dbl = computePoolCalciumHardnessDose({ gallons: 40000, ppm_increase: 20, product_purity_pct: 100 });
  assert.ok(near(dbl.calcium_chloride_lb, full.calcium_chloride_lb * 2), "doubling volume doubles mass");
});

test("Guards: non-positive ppm/volume, purity outside (0,100]", () => {
  assert.ok(computePoolCalciumHardnessDose({ gallons: 0, ppm_increase: 20, product_purity_pct: 77 }).error, "zero volume refused");
  assert.ok(computePoolCalciumHardnessDose({ gallons: 20000, ppm_increase: 0, product_purity_pct: 77 }).error, "zero ppm refused");
  assert.ok(computePoolCalciumHardnessDose({ gallons: 20000, ppm_increase: 20, product_purity_pct: 120 }).error, "purity over 100 refused");
});
