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
