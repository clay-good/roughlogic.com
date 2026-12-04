import test from "node:test";
import assert from "node:assert/strict";
import { computeShelterCapacitySanitation as compute } from "../../calc-relief.js";

// Expected values authored from the American Red Cross shelter standards: usable
// floor area divided by the space per person (20 sq ft for a short evacuation, 40
// for a longer post-disaster stay) gives capacity. Sanitation follows the
// population: 1 toilet and 1 lavatory per 20, 1 shower per 25 (a 15-minute cycle),
// 1.5 gal/person/day of sewage, 5 lb/person/day of solid waste, 1 container per 10.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 10,000 sq ft evacuation shelter at 20 sq ft per person", () => {
  const r = compute({ floor_area_sqft: 10000, shelter_type: "evacuation" });
  assert.equal(r.space_used_sqft, 20);
  assert.equal(r.capacity_count, 500); // 10000 / 20
  assert.equal(r.capacity_evacuation_count, 500);
  assert.equal(r.capacity_40_count, 250); // 10000 / 40
  assert.equal(r.capacity_60_count, Math.floor(10000 / 60 + 1e-9)); // 166
  assert.equal(r.population_count, 500);
  assert.equal(r.toilets_count, Math.ceil(500 / 20)); // 25
  assert.equal(r.lavatories_count, 25);
  assert.equal(r.showers_count, Math.ceil(500 / 25)); // 20
  assert.equal(r.sewage_gal_per_day, 500 * 1.5); // 750
  assert.equal(r.solid_waste_lb_per_day, 500 * 5); // 2500
  assert.equal(r.containers_count, Math.ceil(500 / 10)); // 50
  assert.ok(near(r.shower_cycle_hours, 500 * 0.25 / 20)); // 6.25 h
});

test("post-disaster uses 40 sq ft and flags a population over code and over floor", () => {
  // 10,000 / 40 = 250 capacity; 300 residents exceeds both the floor and a 250 code load.
  const r = compute({
    floor_area_sqft: 10000, shelter_type: "post_disaster", residents_count: 300,
    code_occupant_load_count: 250, existing_toilets_count: 5,
  });
  assert.equal(r.space_used_sqft, 40);
  assert.equal(r.capacity_count, 250);
  assert.equal(r.population_count, 300); // entered residents, not capacity
  assert.equal(r.over_floor_capacity, true);
  assert.equal(r.toilets_count, Math.ceil(300 / 20)); // 15
  assert.equal(r.toilet_shortfall_count, 15 - 5); // 10 more needed
  assert.equal(r.exceeds_code_load, true);
  assert.match(r.code_check, /EXCEEDS the entered code occupant load/);
});
