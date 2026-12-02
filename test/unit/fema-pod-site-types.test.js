// FEMA Point-of-Distribution site types: value-pin + packing mechanics
// (calc-relief.js).
//
// _POD_TYPES is the USACE / FEMA IS-26 Point-of-Distribution typing: the lanes,
// day and night staff, and footprint of each POD type. The mutation screen
// (docs/table-mutation-screen.md) found most of its numbers held by no test. A
// wrong figure mis-plans disaster commodity distribution, so the type specs are
// value-pinned to the published typing.
//
// computePodSiteConfiguration converts a population to the required lanes, then
// packs sites (as many 4-lane Type I as fit, then a Type II for a 2-lane
// remainder and a Type III for the last lane). The test forces exact lane counts
// (household 1, hour 1, 140 veh/lane) and reads the per-type staff and footprint
// back through the all-Type-III and fewest-sites outputs.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePodSiteConfiguration } from "../../calc-relief.js";

// Force `lanes` lanes: vehicles/hour = people (household 1, 1-hour day), 140/lane.
const forLanes = (lanes) =>
  computePodSiteConfiguration({ people_per_day: lanes * 140, household_size: 1, operating_hours: 1, lane_rate_vph: 140 });

test("FEMA POD: Type III is 1 lane, 19 day / 4 night staff, 45,000 sq ft (150 x 300)", () => {
  for (const L of [1, 2, 3, 5]) {
    const r = forLanes(L);
    assert.equal(r.all_iii_sites, L, `${L} lanes -> ${L} Type III sites`);
    assert.equal(r.all_iii_staff_day, 19 * L, `${L} x 19 day staff`);
    assert.equal(r.all_iii_staff_night, 4 * L, `${L} x 4 night staff`);
    assert.equal(r.all_iii_footprint_sqft, 45000 * L, `${L} x 45,000 sq ft`);
  }
});

test("FEMA POD: Type I is 4 lanes, 78 day / 10 night staff, 125,000 sq ft (250 x 500)", () => {
  const r = forLanes(4);
  assert.deepEqual([r.type_i_count, r.type_ii_count, r.type_iii_count], [1, 0, 0], "4 lanes -> one Type I");
  assert.equal(r.fewest_staff_day, 78);
  assert.equal(r.fewest_staff_night, 10);
  assert.equal(r.fewest_footprint_sqft, 125000);
});

test("FEMA POD: Type II is 2 lanes, 34 day / 6 night staff, 75,000 sq ft (250 x 300)", () => {
  const r = forLanes(2);
  assert.deepEqual([r.type_i_count, r.type_ii_count, r.type_iii_count], [0, 1, 0], "2 lanes -> one Type II");
  assert.equal(r.fewest_staff_day, 34);
  assert.equal(r.fewest_staff_night, 6);
  assert.equal(r.fewest_footprint_sqft, 75000);
});

test("FEMA POD: the fewest-sites mix packs Type I first, then a Type II and Type III remainder", () => {
  // 7 lanes = one Type I (4) + one Type II (2) + one Type III (1).
  const r = forLanes(7);
  assert.deepEqual([r.type_i_count, r.type_ii_count, r.type_iii_count], [1, 1, 1]);
  assert.equal(r.fewest_staff_day, 78 + 34 + 19, "staff sum across the mix");
  assert.equal(r.fewest_footprint_sqft, 125000 + 75000 + 45000, "footprint sum across the mix");
  // 8 lanes = two Type I, never four Type II.
  const r8 = forLanes(8);
  assert.deepEqual([r8.type_i_count, r8.type_ii_count, r8.type_iii_count], [2, 0, 0]);
});

test("FEMA POD: one lane serves about 5,000 people a day (the Type III rating) at the defaults", () => {
  // lane capacity = lane_rate x hours x household = 140 x 12 x 3.
  const r = computePodSiteConfiguration({ people_per_day: 48000, household_size: 3, operating_hours: 12, lane_rate_vph: 140 });
  assert.equal(r.lane_capacity_people_per_day, 140 * 12 * 3);
  assert.equal(r.lane_capacity_people_per_day, 5040);
});

test("FEMA POD: a non-positive population is refused", () => {
  assert.ok(computePodSiteConfiguration({ people_per_day: 0 }).error);
});
