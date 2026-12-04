import test from "node:test";
import assert from "node:assert/strict";
import { computeReliefCommodityTruckloads as compute } from "../../calc-relief.js";

// Expected values authored from the USACE / FEMA commodity planning model: a 40%
// visit factor applied to the population without power gives the people served;
// each is planned at 3 L of water, 2 meals, and 8 lb of ice per day. Commodities
// are ordered in truckloads (water 18,000 L, meals 21,744, ice 40,000 lb), and a
// period load rounds up the period total rather than each day.
const L_PER_GAL = 3.785411784;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100,000 without power resolves through the 40% visit factor", () => {
  const r = compute({ population_without_power_count: 100000, planning_days: 3 });
  assert.equal(r.uses_impacted, false);
  assert.equal(r.people_served_count, 100000 * 0.4); // 40,000
  // Water: 40,000 x 3 L = 120,000 L/day = 120000/3.785... gal.
  assert.equal(r.water_l_per_day, 120000);
  assert.ok(near(r.water_gal_per_day, 120000 / L_PER_GAL));
  assert.ok(near(r.water_truck_ratio, 120000 / 18000)); // 6.667
  assert.equal(r.water_trucks_per_day, 7); // ceil(6.667)
  // Meals: 40,000 x 2 = 80,000/day; 80000/21744 = 3.679 -> 4 trucks.
  assert.equal(r.meals_per_day, 80000);
  assert.ok(near(r.meal_truck_ratio, 80000 / 21744));
  assert.equal(r.meal_trucks_per_day, 4);
  // Ice: 40,000 x 8 = 320,000/day; /40,000 = 8 trucks exactly.
  assert.equal(r.ice_lb_per_day, 320000);
  assert.equal(r.ice_truck_ratio, 8);
  assert.equal(r.ice_trucks_per_day, 8);
  assert.equal(r.trucks_per_day_total, 7 + 4 + 8); // 19
  assert.equal(r.people_per_water_truck_count, 18000 / 3); // 6000
});

test("period truckloads round up the period total, not each day", () => {
  const r = compute({ population_without_power_count: 100000, planning_days: 3 });
  // water 6.667/day x 3 = 20.0 -> 20; meals 3.679 x 3 = 11.04 -> 12; ice 8 x 3 = 24.
  assert.equal(r.water_trucks_period, Math.ceil(120000 / 18000 * 3 - 1e-9)); // 20
  assert.equal(r.meal_trucks_period, 12);
  assert.equal(r.ice_trucks_period, 24);
});

test("an entered impacted population is used as-is, with tarps and shelter loads", () => {
  const r = compute({ impacted_population_count: 5000, damaged_homes_count: 8800, shelter_residents_count: 1000, planning_days: 2 });
  assert.equal(r.uses_impacted, true);
  assert.equal(r.people_served_count, 5000); // no visit factor
  assert.equal(r.tarps_count, 8800);
  assert.equal(r.tarp_trucks, Math.ceil(8800 / 4400)); // 2
  assert.equal(r.shelter_mixed_loads_per_day, Math.ceil(1000 / 500)); // 2
  assert.equal(r.meals_period_count, 5000 * 2 * 2); // 20,000
});
