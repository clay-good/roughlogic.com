// A field labelled as a COVERAGE is what one mat, roll, box, batt, bag, slab
// or pallet covers. It is never the surface being covered, so it is not a
// candidate for a plan area read off "30 by 40".
//
// Every one of the 13 such fields in the catalogue is per-item. Most are caught
// by their noun, but "Slab coverage" and "Pallet coverage" are not, and they
// sit beside the lawn area on the sod takeoff: three area boxes, no way to
// choose, so "how much sod for a 30x40 back yard" filled nothing (2026-12-08).
import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

const SOD_ROWS = [
  { d: "lawn_ft2", l: "Lawn area to sod", k: "number", u: "ft2", r: 1 },
  { d: "waste_pct", l: "Cut / edge waste", k: "number", u: "pct" },
  { d: "slab_ft2", l: "Slab coverage", k: "number", u: "ft2", r: 1 },
  { d: "pallet_ft2", l: "Pallet coverage", k: "number", u: "ft2", r: 1 },
];

test("a plan area skips the per-item coverage boxes beside it", () => {
  const r = queryFill("how much sod for a 30x40 back yard", SOD_ROWS);
  assert.equal(r.filled.lawn_ft2, "1200");
  assert.equal(r.filled.slab_ft2, undefined);
  assert.equal(r.filled.pallet_ft2, undefined);
});

test("the one real area still fills when nothing else competes", () => {
  const rows = [{ d: "lawn_ft2", l: "Lawn area to sod", k: "number", u: "ft2", r: 1 }];
  assert.equal(queryFill("how much sod for a 30 by 40 lawn", rows).filled.lawn_ft2, "1200");
});

// An area measured PER something holds a share, not a whole, and a deduction
// is not the surface either. All 20 such fields in the catalogue are per-item
// amounts or deductions, and each sat beside the one real plan area, so five
// tiles could read no area at all from "50 by 80" (2026-12-08). This is the
// reading the same-unit pass already applies, brought forward to the product
// the plan reader computes.
test("a plan area skips a per-something area and a deduction", () => {
  const extinguisher = [
    { d: "floor_area_sf", l: "Floor area", k: "number", u: "ft2", r: 1 },
    { d: "cap_sf", l: "Area cap per extinguisher", k: "number", u: "ft2", r: 1 },
  ];
  const r = queryFill("how many fire extinguishers for a 50 by 80 floor", extinguisher);
  assert.equal(r.filled.floor_area_sf, "4000");
  assert.equal(r.filled.cap_sf, undefined);

  const gutters = [
    { d: "roof_area_sf", l: "Tributary roof area", k: "number", u: "ft2", r: 1 },
    { d: "max_per_ds", l: "Max area per downspout", k: "number", u: "ft2", r: 1 },
  ];
  assert.equal(queryFill("how many downspouts for a 30 by 40 roof", gutters).filled.roof_area_sf, "1200");

  const texture = [
    { d: "gross_sf", l: "Gross area to texture", k: "number", u: "ft2", r: 1 },
    { d: "openings_sf", l: "Openings to deduct", k: "number", u: "ft2" },
  ];
  assert.equal(queryFill("how much texture for a 20 by 30 slab", texture).filled.gross_sf, "600");
});
