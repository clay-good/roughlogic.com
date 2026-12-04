// Emergency water disinfection by bleach: value-pin (calc-reliefwater.js).
//
// computeEmergencyWaterBleachDose: the EPA "Emergency Disinfection of Drinking Water" table -- 6 drops
//   of 8.25% bleach per gallon (8 of 6%, any other strength scaled from the 6% row to the same chlorine
//   mass), doubled for cloudy water; 1 drop = 1/96 tsp; dose mg/L = mL x strength% x 10 / litres.
//   Expected values authored from the EPA table and the exact US customary conversions (1 tsp =
//   4.92892159375 mL, 1 gal = 3.785411784 L), not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEmergencyWaterBleachDose as compute } from "../../calc-reliefwater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const ML_PER_TSP = 4.92892159375;
const L_PER_GAL = 3.785411784;

test("55 gal of cloudy water, 8.25% bleach", () => {
  const r = compute({ water_volume: 55, volume_unit: "gal", bleach_strength_pct: 8.25, water_condition: "cloudy" });
  assert.equal(r.drops_per_gal, 6, "EPA table: 6 drops of 8.25% per gallon");
  assert.equal(r.base_drops, 6 * 55, "330 drops at the base rate");
  assert.ok(near(r.base_tsp, 330 / 96), "330 drops x 1/96 tsp = 3.4375 tsp");
  assert.ok(near(r.base_ml, 330 * ML_PER_TSP / 96), "~ 16.94 mL");
  assert.ok(near(r.water_l, 55 * L_PER_GAL), "208.2 L");
  assert.ok(near(r.base_dose_mg_l, (330 * ML_PER_TSP / 96) * 8.25 * 10 / (55 * L_PER_GAL)), "~ 6.71 mg/L");
  assert.equal(r.applied_drops, 2 * 330, "cloudy water doubles the dose to 660 drops");
});

test("an off-table strength scales from the EPA 6% row (8 x 6 / strength)", () => {
  const r = compute({ water_volume: 1, volume_unit: "gal", bleach_strength_pct: 5, water_condition: "clear" });
  assert.ok(near(r.drops_per_gal, 8 * 6 / 5), "5% -> 9.6 drops per gallon");
});

test("a strength above 15% is rejected as not a household bleach", () => {
  assert.ok(compute({ water_volume: 1, bleach_strength_pct: 20 }).error);
});
