// Portable extinguisher coverage (NFPA 10): value-pin (calc-fire.js).
//
// computeExtinguisherCoverage: Class A travel is 75 ft, Class K 30 ft, Class B entered (30/50 ft). On an
//   ideal square grid the worst point is a square's center, so spacing = travel x sqrt(2) and area per
//   unit = 2 x travel^2 (2 x 75^2 = 11,250, the area cap). Required = max(by travel, by area cap).
//   Authored from NFPA 10, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeExtinguisherCoverage as compute } from "../../calc-fire.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Class A: travel 75 ft and the 11,250 sq ft cap are the same limit", () => {
  const r = compute({ floor_area_sf: 50000, hazard_class: "A", area_cap_sf: 11250 });
  assert.equal(r.travel_used_ft, 75);
  assert.ok(near(r.grid_spacing_ft, 75 * Math.SQRT2), "~106.1 ft");
  assert.ok(near(r.area_per_unit_sf, 11250), "2 * 75^2");
  assert.equal(r.cap_matches_geometry, true);
  assert.equal(r.by_travel, 5, "ceil(50000/11250)");
  assert.equal(r.by_area_cap, 5);
  assert.equal(r.required_extinguishers, 5);
  assert.equal(r.travel_governs, true);
});

test("Class K uses a 30 ft travel distance", () => {
  const r = compute({ floor_area_sf: 5000, hazard_class: "K" });
  assert.equal(r.travel_used_ft, 30);
  assert.ok(near(r.area_per_unit_sf, 1800), "2 * 30^2");
  assert.equal(r.by_travel, Math.ceil(5000 / 1800 - 1e-9), "ceil(5000/1800) = 3");
});

test("Class B uses the entered travel distance", () => {
  const r = compute({ floor_area_sf: 20000, hazard_class: "B", travel_distance_ft: 50 });
  assert.equal(r.travel_used_ft, 50);
  assert.ok(near(r.area_per_unit_sf, 5000), "2 * 50^2");
  assert.equal(r.by_travel, 4, "ceil(20000/5000)");
});

test("Class B travel over 50 ft is rejected", () => {
  const r = compute({ floor_area_sf: 20000, hazard_class: "B", travel_distance_ft: 60 });
  assert.ok(r.error && /50 ft/.test(r.error));
});
