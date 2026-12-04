import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMainDisinfectionChlorine } from "../../calc-disinfect.js";

// AWWA C651 water-main disinfection dosing. The expected figures are authored
// from the published water-industry relations, NOT read from the code:
//   pipe volume  = 0.0408 * d(in)^2 * L(ft) gallons   (pi/4 * 12/231 ~ 0.0408)
//   chlorine lb  = volume(MG) * dose(mg/L) * 8.34      (the "pounds formula")
//   dry product  = chlorine lb / available-fraction    (Ca-hypochlorite by weight)
//   liquid gal   = chlorine lb / (8.34 * trade-fraction) (NaOCl, labeled by trade %)
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("pipe volume = 0.0408 d^2 L (8 in main, 1000 ft -> 2611 gal)", () => {
  const r = computeMainDisinfectionChlorine({ diameter_in: 8, length_ft: 1000, dose_mg_l: 25, product_pct: 65 });
  assert.ok(near(r.volume_gal, 0.0408 * 8 * 8 * 1000));
  assert.ok(near(r.volume_gal, 2611.2));
});

test("chlorine weight = volume(MG) x dose x 8.34", () => {
  const r = computeMainDisinfectionChlorine({ diameter_in: 8, length_ft: 1000, dose_mg_l: 25, product_pct: 65 });
  // 2611.2 gal = 0.0026112 MG; x 25 mg/L x 8.34 lb/gal.
  assert.ok(near(r.available_cl_lb, (2611.2 / 1e6) * 25 * 8.34));
  assert.ok(near(r.available_cl_lb, 0.5444352));
});

test("calcium hypochlorite dry weight divides by the available fraction", () => {
  const r = computeMainDisinfectionChlorine({ diameter_in: 8, length_ft: 1000, dose_mg_l: 25, product_pct: 65 });
  assert.ok(near(r.product_lb, 0.5444352 / 0.65));
  assert.ok(near(r.product_lb, 0.8375926153846154));
});

test("liquid hypochlorite uses gallons: lb / (8.34 x trade fraction), no SG divide", () => {
  const r = computeMainDisinfectionChlorine({ diameter_in: 8, length_ft: 1000, dose_mg_l: 25, product_pct: 65 });
  assert.ok(near(r.liquid_gal, 0.5444352 / (8.34 * 0.65)));
  assert.ok(near(r.liquid_gal, 0.10043076923076923));
});

test("guards: positive diameter, length, dose, and a valid percent", () => {
  assert.ok(computeMainDisinfectionChlorine({ diameter_in: 0 }).error);
  assert.ok(computeMainDisinfectionChlorine({ diameter_in: 8, length_ft: 0 }).error);
  assert.ok(computeMainDisinfectionChlorine({ diameter_in: 8, length_ft: 100, dose_mg_l: 0 }).error);
  assert.ok(computeMainDisinfectionChlorine({ diameter_in: 8, length_ft: 100, product_pct: 101 }).error);
});
