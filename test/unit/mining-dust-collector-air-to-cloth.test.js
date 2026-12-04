// Dust collector air-to-cloth ratio: value-pin (calc-mining.js).
//
// computeDustCollectorAirToCloth: the ratio is a velocity through the fabric. Area per bag =
//   pi x (d/12) x length; cloth area = bag count x area per bag; A/C = airflow / cloth area.
//   Bags out of service shrink the denominator (ACGIH Industrial Ventilation). Only the generic
//   sweeps drove it. Values authored from the relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDustCollectorAirToCloth as compute } from "../../calc-mining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12,000 cfm, 200 bags, 6 in x 8 ft, range 3-5, 30 bags out", () => {
  const r = compute({ airflow_cfm: 12000, bag_count: 200, bag_diameter_in: 6, bag_length_ft: 8, range_low: 3, range_high: 5, bags_out_of_service: 30 });
  assert.ok(near(r.area_per_bag_sqft, Math.PI * (6 / 12) * 8), "12.57 sq ft per bag");
  assert.ok(near(r.cloth_area_sqft, 200 * Math.PI * (6 / 12) * 8), "2513 sq ft cloth");
  assert.ok(near(r.air_to_cloth, 12000 / (200 * Math.PI * (6 / 12) * 8)), "4.77 ft/min");
  assert.equal(r.in_range, true, "within 3-5");
});

test("Bags out of service raise the ratio by 1/(1 - fraction out)", () => {
  const r = compute({ airflow_cfm: 12000, bag_count: 200, bag_diameter_in: 6, bag_length_ft: 8, range_low: 3, range_high: 5, bags_out_of_service: 30 });
  assert.ok(near(r.derated_cloth_area_sqft, 170 * Math.PI * (6 / 12) * 8), "170 bags left");
  assert.ok(near(r.derated_air_to_cloth, 12000 / (170 * Math.PI * (6 / 12) * 8)), "5.62 ft/min");
  assert.ok(near(r.derated_increase_pct, (200 / 170 - 1) * 100), "17.6% higher");
});

test("Guards: non-positive airflow, bag count", () => {
  assert.ok(compute({ airflow_cfm: 0, bag_count: 200, bag_diameter_in: 6, bag_length_ft: 8 }).error, "airflow positive");
  assert.ok(compute({ airflow_cfm: 12000, bag_count: 0, bag_diameter_in: 6, bag_length_ft: 8 }).error, "bag count positive");
});
