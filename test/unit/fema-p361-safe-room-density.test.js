// FEMA P-361 safe-room occupant densities: value-pin + capacity mechanics
// (calc-relief.js).
//
// _SAFE_ROOM gives the floor area per person (sq ft) a safe room must provide,
// by hazard and occupant type, from FEMA P-361 / ICC 500. The mutation screen
// (docs/table-mutation-screen.md) found most of its numbers held by no test. Too
// little area per person overcrowds a life-safety shelter, so the densities are
// value-pinned to the FEMA table.
//
// computeSafeRoomCapacity returns the per-person areas (standing_sqft,
// wheelchair_sqft, bed_sqft) and solves for the occupant capacity. The test pins
// each density, the hazard/occupant relationships, and FEMA's documented anchor
// (a 4,800 sq ft tornado community room holds 955 occupants).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSafeRoomCapacity } from "../../calc-relief.js";

// FEMA P-361 standing area per person (sq ft) by room type.
const STANDING = {
  community_tornado: 5,
  community_hurricane: 20,
  residential_tornado_1_2_family: 3,
  residential_tornado_other: 5,
  residential_hurricane_1_2_family: 7,
  residential_hurricane_other: 10,
};

const run = (room_type, over = {}) =>
  computeSafeRoomCapacity({ room_type, gross_area_sqft: 1000, usable_method: "net", net_usable_area_sqft: 1000, bed_spaces_count: 0, ...over });

test("FEMA P-361: the standing area per person matches the table for every room type", () => {
  for (const [room_type, sqft] of Object.entries(STANDING)) {
    assert.equal(run(room_type).standing_sqft, sqft, `${room_type} standing sq ft`);
  }
});

test("FEMA P-361: the community wheelchair and bedridden areas are 10/30 (tornado) and 20/40 (hurricane)", () => {
  const tor = run("community_tornado");
  assert.equal(tor.wheelchair_sqft, 10);
  assert.equal(tor.bed_sqft, 30);
  const hur = run("community_hurricane");
  assert.equal(hur.wheelchair_sqft, 20);
  assert.equal(hur.bed_sqft, 40);
});

test("FEMA P-361: a hurricane shelter needs more area per person than the matching tornado shelter", () => {
  assert.ok(STANDING.community_hurricane > STANDING.community_tornado);
  assert.ok(STANDING.residential_hurricane_1_2_family > STANDING.residential_tornado_1_2_family);
  assert.ok(STANDING.residential_hurricane_other > STANDING.residential_tornado_other);
  // Within a community room, a wheelchair space is at least a standing space and a bed is larger still.
  for (const rt of ["community_tornado", "community_hurricane"]) {
    const r = run(rt);
    assert.ok(r.wheelchair_sqft >= r.standing_sqft, `${rt}: wheelchair >= standing`);
    assert.ok(r.bed_sqft > r.wheelchair_sqft, `${rt}: bed > wheelchair`);
  }
});

test("FEMA P-361: the documented anchor -- a 4,800 sq ft tornado community room holds 955 occupants", () => {
  const r = computeSafeRoomCapacity({ room_type: "community_tornado", gross_area_sqft: 4800, usable_method: "net", net_usable_area_sqft: 4800, bed_spaces_count: 0 });
  assert.equal(r.occupant_capacity_count, 955);
});

test("FEMA P-361: a residential room is capped at the standing density and routed to community criteria above 16", () => {
  // 1,000 usable sq ft of 1-2 family tornado room at 3 sq ft/person -> 333 standing.
  const r = run("residential_tornado_1_2_family");
  assert.equal(r.simple_capacity_count, Math.floor(1000 / 3));
  assert.equal(r.residential_limit_exceeded, true, "over 16 occupants routes to community criteria");
});

test("FEMA P-361: the usable-area reduction factors are 50% / 35% / 15% of gross", () => {
  // usable = gross x (1 - reduction). A 1,000 sq ft gross footprint:
  const concentrated = computeSafeRoomCapacity({ room_type: "community_tornado", gross_area_sqft: 1000, usable_method: "concentrated_50" });
  assert.equal(concentrated.usable_area_sqft, 500, "concentrated furnishings remove 50%");
  const unconcentrated = computeSafeRoomCapacity({ room_type: "community_tornado", gross_area_sqft: 1000, usable_method: "unconcentrated_35" });
  assert.equal(unconcentrated.usable_area_sqft, 650, "unconcentrated furnishings remove 35%");
  const openPlan = computeSafeRoomCapacity({ room_type: "community_tornado", gross_area_sqft: 1000, usable_method: "open_plan_15" });
  assert.equal(openPlan.usable_area_sqft, 850, "open plan removes 15%");
  // More furnishing removes more usable area, so capacity falls the same way.
  assert.ok(concentrated.occupant_capacity_count < unconcentrated.occupant_capacity_count);
  assert.ok(unconcentrated.occupant_capacity_count < openPlan.occupant_capacity_count);
});

test("FEMA P-361: an unknown room type is refused", () => {
  assert.ok(computeSafeRoomCapacity({ room_type: "basement", gross_area_sqft: 1000, usable_method: "net", net_usable_area_sqft: 1000 }).error);
});
