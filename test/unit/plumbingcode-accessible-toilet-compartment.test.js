// Accessible toilet compartment screen (2010 ADA Standards): value-pin (calc-plumbingcode.js).
//
// computeAccessibleToiletCompartment: 604.8.1.1 wheelchair compartment >= 60 in wide, >= 56 in deep
//   (wall-hung) or >= 59 in (floor-mounted); 604.8.2.1 ambulatory compartment 35-37 in wide window,
//   >= 60 in deep; 213.3.1 requires the ambulatory compartment IN ADDITION where >= 6 compartments OR
//   urinals + water closets >= 6 fixtures. Thresholds authored from the ADA Standards, not the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAccessibleToiletCompartment as compute } from "../../calc-plumbingcode.js";

test("wall-hung wheelchair compartment: depth minimum is 56 in", () => {
  const r = compute({ compartment_count: 3, urinal_count: 0, water_closet_count: 3, wheelchair_width_in: 60, wheelchair_depth_in: 56, wc_mounting: "wall-hung" });
  assert.equal(r.required_wheelchair_depth_in, 56);
  assert.equal(r.wheelchair_width_ok, true, "60 >= 60");
  assert.equal(r.wheelchair_depth_ok, true, "56 >= 56");
  assert.equal(r.wheelchair_ok, true);
  assert.equal(r.ambulatory_required, false, "3 compartments, 3 fixtures");
  assert.equal(r.passes, true);
});

test("floor-mounted raises the depth minimum to 59 in", () => {
  const r = compute({ compartment_count: 2, urinal_count: 0, water_closet_count: 2, wheelchair_width_in: 60, wheelchair_depth_in: 56, wc_mounting: "floor-mounted" });
  assert.equal(r.required_wheelchair_depth_in, 59);
  assert.equal(r.wheelchair_depth_ok, false, "56 < 59 for floor-mounted");
  assert.equal(r.wheelchair_depth_deficit_in, 3, "59 - 56");
  assert.equal(r.survives_mounting_swap, true, "56 in would pass as wall-hung, so a fixture swap flips the verdict");
  assert.equal(r.passes, false);
});

test("width short of 60 in fails", () => {
  const r = compute({ compartment_count: 2, water_closet_count: 2, wheelchair_width_in: 58, wheelchair_depth_in: 60, wc_mounting: "wall-hung" });
  assert.equal(r.wheelchair_width_ok, false, "58 < 60");
  assert.equal(r.wheelchair_width_deficit_in, 2, "60 - 58");
  assert.equal(r.passes, false);
});

test("six compartments trigger the ambulatory requirement", () => {
  const r = compute({ compartment_count: 6, urinal_count: 0, water_closet_count: 6, wheelchair_width_in: 60, wheelchair_depth_in: 56, wc_mounting: "wall-hung", ambulatory_provided: "no" });
  assert.equal(r.by_compartments, true, "6 >= 6");
  assert.equal(r.ambulatory_required, true);
  assert.equal(r.ambulatory_missing, true);
  assert.equal(r.passes, false);
});

test("urinals carry the fixture limb over six when compartments do not", () => {
  const r = compute({ compartment_count: 3, urinal_count: 3, water_closet_count: 3, wheelchair_width_in: 60, wheelchair_depth_in: 56, wc_mounting: "wall-hung", ambulatory_provided: "no" });
  assert.equal(r.fixture_total, 6, "3 WC + 3 urinals");
  assert.equal(r.by_compartments, false, "only 3 compartments");
  assert.equal(r.by_fixtures, true, "6 fixtures >= 6");
  assert.equal(r.fixtures_alone_trigger, true);
  assert.equal(r.ambulatory_required, true);
  assert.equal(r.passes, false, "ambulatory required and not provided");
});

test("ambulatory compartment width window is 35-37 in; 38 is too wide", () => {
  const wide = compute({ compartment_count: 6, water_closet_count: 6, wheelchair_width_in: 60, wheelchair_depth_in: 56, wc_mounting: "wall-hung", ambulatory_provided: "yes", ambulatory_width_in: 38, ambulatory_depth_in: 60 });
  assert.equal(wide.ambulatory_too_wide, true, "38 > 37");
  assert.equal(wide.ambulatory_width_ok, false);
  assert.equal(wide.passes, false);
  const narrow = compute({ compartment_count: 6, water_closet_count: 6, wheelchair_width_in: 60, wheelchair_depth_in: 56, wc_mounting: "wall-hung", ambulatory_provided: "yes", ambulatory_width_in: 34, ambulatory_depth_in: 60 });
  assert.equal(narrow.ambulatory_width_ok, false, "34 < 35");
  assert.equal(narrow.ambulatory_too_wide, false);
});

test("ambulatory compartment depth minimum is 60 in", () => {
  const r = compute({ compartment_count: 6, water_closet_count: 6, wheelchair_width_in: 60, wheelchair_depth_in: 56, wc_mounting: "wall-hung", ambulatory_provided: "yes", ambulatory_width_in: 36, ambulatory_depth_in: 60 });
  assert.equal(r.ambulatory_depth_ok, true, "60 >= 60");
  assert.equal(r.ambulatory_width_ok, true, "36 in is inside 35-37");
  assert.equal(r.ambulatory_ok, true);
  assert.equal(r.passes, true);
});
