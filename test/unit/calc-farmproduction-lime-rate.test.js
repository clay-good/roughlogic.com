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

// spec-v2023 firewood-for-heating, authored from MU Extension G5450 Table 1, not the code.
import { computeFirewoodForHeating } from "../../calc-farmproduction.js";
test("firewood-for-heating: MU G5450 Table 1 -- one cord per replacement-fuel row", () => {
  // 108 gal oil, 165 gal propane, 3,341 kWh each come back as one cord within 1%;
  // G5450 prints 150 therms where its footnotes give 152, so gas is held to 2%.
  for (const [fuel, q, tol] of [["oil", 108, 0.01], ["propane", 165, 0.01], ["electric", 3341, 0.01], ["gas", 150, 0.02]]) {
    const r = computeFirewoodForHeating({ fuel, annual_fuel: q });
    assert.ok(Math.abs(r.cords_exact - 1) < tol, `${fuel} ${r.cords_exact}`);
  }
  // The cord's usable heat is 80 x 40 x 7,100 x 0.5 = 11.36 million Btu (G5450: 11.4).
  assert.ok(Math.abs(computeFirewoodForHeating({}).cord_usable_mmbtu - 11.36) < 1e-9);
});

test("firewood-for-heating: heat is conserved and efficiency trades one-for-one", () => {
  // Doubling the stove efficiency halves the cords; the usable heat burned equals the heat delivered now.
  const a = computeFirewoodForHeating({ fuel: "propane", annual_fuel: 600, stove_eff_pct: 30 });
  const b = computeFirewoodForHeating({ fuel: "propane", annual_fuel: 600, stove_eff_pct: 60 });
  assert.ok(Math.abs(a.cords_exact - 2 * b.cords_exact) < 1e-9);
  assert.ok(Math.abs(b.cords_exact * b.cord_usable_mmbtu - 600 * 92000 * 0.75 / 1e6) < 1e-9);
  // An entered efficiency overrides the 75% default; electric defaults to 100%.
  assert.ok(Math.abs(computeFirewoodForHeating({ fuel: "gas", annual_fuel: 1000, current_eff_pct: 95 }).heat_mmbtu - 95) < 1e-9);
  assert.ok(Math.abs(computeFirewoodForHeating({ fuel: "electric", annual_fuel: 10000 }).heat_mmbtu - 34) < 1e-9);
});
