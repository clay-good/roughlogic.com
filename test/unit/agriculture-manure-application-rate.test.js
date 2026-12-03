// Nutrient-based manure application rate: value-pin (calc-agriculture.js).
//
// computeManureApplicationRate: available nutrient per unit = total nutrient x first-year availability%;
//   application rate = crop requirement / available-per-unit (ton/acre for solid, 1,000 gal/acre for
//   liquid) (USDA NRCS Code 590). Only the generic sweeps drove it. The balance is authored here, not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeManureApplicationRate as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("150 lb/acre need, 10 lb/ton manure at 50% availability -> 5 avail, 30 ton/acre", () => {
  const r = compute({ crop_need: 150, total_nutr: 10, availability: 50, form: "solid" });
  assert.ok(near(r.available_per_unit, 10 * 50 / 100), "total x availability% = 5 lb/ton");
  assert.ok(near(r.rate, 150 / 5), "need / available = 30 ton/acre");
  assert.ok(near(r.applied_nutrient, 150), "rate x available closes back on the crop need");
  assert.equal(r.form, "solid");
});

test("Liquid form carries through; higher availability lowers the rate", () => {
  const r = compute({ crop_need: 150, total_nutr: 30, availability: 40, form: "liquid" });
  assert.ok(near(r.available_per_unit, 30 * 40 / 100), "12 lb/1000 gal available");
  assert.ok(near(r.rate, 150 / 12), "12.5 (x1000 gal)/acre");
  assert.equal(r.form, "liquid");
});

test("Guards: availability as a percent, valid form, positive need and nutrient", () => {
  assert.ok(compute({ crop_need: 150, total_nutr: 10, availability: 0.5, form: "solid" }).error, "fraction availability refused");
  assert.ok(compute({ crop_need: 150, total_nutr: 10, availability: 50, form: "gas" }).error, "bad form refused");
  assert.ok(compute({ crop_need: 0, total_nutr: 10, availability: 50, form: "solid" }).error, "zero need refused");
  assert.ok(compute({ crop_need: 150, total_nutr: 0, availability: 50, form: "solid" }).error, "zero nutrient refused");
});
