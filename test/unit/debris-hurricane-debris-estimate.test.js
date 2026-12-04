// USACE hurricane debris estimating model: value-pin (calc-debris.js).
//
// computeHurricaneDebrisEstimate: FEMA-325 Appendix B, Q = H x C x V x B x S with H = population/3; the
//   published factors are C = {1:2,2:8,3:26,4:50,5:80} cy/household, V light/medium/heavy 1.1/1.3/1.5,
//   B 1.0/1.2/1.3, S 1.0/1.3; the band is +/-30%; woody tons use 4 cy/ton (hardwood), C&D 2 cy/ton.
//   Expected values authored from the published model and factors, not read from the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHurricaneDebrisEstimate as compute } from "../../calc-debris.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("45,000 people, category 3, medium veg, light commercial, wet storm", () => {
  const r = compute({ population: 45000, persons_per_household: 3, storm_category: 3, vegetation: "medium", commercial: "light", precipitation: "medium_heavy", woody_fraction: 0.3, wood_type: "hardwood" });
  const debris = 15000 * 26 * 1.3 * 1.0 * 1.3;
  assert.ok(near(r.households, 45000 / 3), "15,000 households");
  assert.ok(near(r.category_cy_per_household, 26), "category 3 = 26 cy/household");
  assert.ok(near(r.debris_cy, debris), "Q = H C V B S ~ 659,100 cy");
  assert.ok(near(r.debris_low_cy, debris * 0.7), "-30% band");
  assert.ok(near(r.debris_high_cy, debris * 1.3), "+30% band");
  assert.ok(near(r.woody_cy, debris * 0.3), "30% woody");
  assert.ok(near(r.cd_cy, debris * 0.7), "70% C&D");
  assert.ok(near(r.woody_tons, debris * 0.3 / 4), "hardwood 4 cy/ton");
  assert.ok(near(r.cd_tons, debris * 0.7 / 2), "C&D 2 cy/ton");
  assert.ok(near(r.cd_landfill_cy, debris * 0.7 * 0.38), "Andrew C&D split: 38% landfill");
});

test("the category factor carries the spread: cat 5 is 40x cat 1 per household", () => {
  const c1 = compute({ population: 3000, storm_category: 1, vegetation: "light", commercial: "light", precipitation: "none_light" });
  const c5 = compute({ population: 3000, storm_category: 5, vegetation: "light", commercial: "light", precipitation: "none_light" });
  assert.ok(near(c5.debris_cy / c1.debris_cy, 80 / 2), "80 / 2 = 40x");
});
