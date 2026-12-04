// Mine face ventilation: value-pin (calc-mining.js).
//
// computeMineFaceVentilation: delivered air = fan rating x tubing efficiency; face velocity =
//   delivered / heading cross-section; the governing requirement is the LARGEST of the
//   sweep-velocity demand (area x min velocity) and the diesel-dilution demand (units x rate each).
//   Only the generic sweeps drove it. Values authored from the relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMineFaceVentilation as compute } from "../../calc-mining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("18x14 heading, 25,000 cfm fan at 70% tubing, 2 diesels at 10,000 cfm each", () => {
  const r = compute({ heading_width_ft: 18, heading_height_ft: 14, fan_airflow_cfm: 25000, tubing_efficiency_pct: 70, diesel_units: 2, diesel_cfm_each: 10000, min_face_velocity_fpm: 60 });
  assert.ok(near(r.heading_area_sqft, 18 * 14), "252 sq ft");
  assert.ok(near(r.delivered_cfm, 25000 * 0.7), "17,500 cfm at the face");
  assert.ok(near(r.leakage_cfm, 25000 - 17500), "7,500 cfm lost in tubing");
  assert.ok(near(r.face_velocity_fpm, 17500 / 252), "69.4 fpm");
  assert.ok(near(r.velocity_required_cfm, 252 * 60), "15,120 cfm for sweep");
  assert.ok(near(r.diesel_required_cfm, 2 * 10000), "20,000 cfm for diesel");
  assert.ok(near(r.governing_cfm, 20000), "diesel dilution governs");
  assert.equal(r.governing, "diesel dilution");
  assert.equal(r.meets_governing, false, "17,500 short of 20,000");
});

test("Diesel dilution is additive and can govern though the velocity check passes", () => {
  const r = compute({ heading_width_ft: 18, heading_height_ft: 14, fan_airflow_cfm: 25000, tubing_efficiency_pct: 70, diesel_units: 2, diesel_cfm_each: 10000, min_face_velocity_fpm: 60 });
  assert.equal(r.velocity_ok, true, "face velocity meets the minimum");
  assert.equal(r.diesel_ok, false, "yet short on diesel dilution");
  assert.ok(near(r.efficiency_needed_pct, 20000 / 25000 * 100), "80% tubing would clear it");
  assert.equal(r.max_diesel_units, 1, "delivered air supports only 1 machine");
});

test("Guards: non-positive geometry, out-of-range efficiency", () => {
  assert.ok(compute({ heading_width_ft: 0, heading_height_ft: 14, fan_airflow_cfm: 25000, diesel_cfm_each: 10000 }).error, "width positive");
  assert.ok(compute({ heading_width_ft: 18, heading_height_ft: 14, fan_airflow_cfm: 25000, tubing_efficiency_pct: 150, diesel_cfm_each: 10000 }).error, "efficiency <= 100");
});
