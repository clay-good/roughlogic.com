// Disinfectant contact (dwell) time: value-pin (calc-restoration.js).
//
// computeDisinfectantDwell: the typical label contact time by product class, with the two rules that govern
//   efficacy: keep the surface visibly wet for the full contact time, and pre-clean to remove organic soil
//   first. Quats, bleach, phenolics and botanicals run about 10 min; accelerated hydrogen peroxide is faster
//   (1-5 min). Expected values authored from the published product-class references, not read from the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDisinfectantDwell as compute } from "../../calc-restoration.js";

test("quaternary ammonium runs about a 10-minute contact time", () => {
  const r = compute({ product_class: "quat" });
  assert.equal(r.typical_contact_min, "10 min");
  assert.match(r.product_class, /quaternary ammonium/);
  assert.match(r.keep_wet_rule, /visibly wet/, "wet-dwell rule stated");
  assert.match(r.pre_clean_rule, /organic load/, "pre-clean rule stated");
});

test("accelerated hydrogen peroxide is the fast one at 1-5 min", () => {
  const r = compute({ product_class: "ahp" });
  assert.equal(r.typical_contact_min, "1-5 min");
});

test("bleach, phenolic and botanical each run about 10 min", () => {
  assert.equal(compute({ product_class: "bleach" }).typical_contact_min, "10 min");
  assert.equal(compute({ product_class: "phenolic" }).typical_contact_min, "10 min");
  assert.equal(compute({ product_class: "botanical" }).typical_contact_min, "10 min");
});

test("an unknown product class is rejected", () => {
  assert.ok(compute({ product_class: "ozone" }).error, "not in the table");
});
