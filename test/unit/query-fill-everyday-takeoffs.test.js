// FOUR EVERYDAY TAKEOFF QUESTIONS THAT FOUND NOTHING (2026-12-08).
//
// - "rolls of insulation for 500 square feet": three area fields, two of them
//   coverages per batt and per bag, so the area had no single home. An area
//   with no "per"/"each" beside it now goes to the one area field that is not
//   a coverage rate.
// - "a 20 foot 2x12": lumber weight asks for the DRESSED size, which the
//   nominal call-out may never fill. It now gets the PS 20 dry dressed size of
//   dimension lumber (nominal 1 to 4 thick): 2x12 = 1.5 x 11.25 in.
// - "fence for a 100 by 50 yard": the fence runs around it, 2 x (100 + 50) =
//   300 ft, on a tile with one fence-run length.
// - "a 55 gallon drum of water", "10 post holes", "a 2x12 weigh": curated
//   phrases now reach liquid-weight, post-hole-concrete and lumber-weight.
import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";
import { answerQuery } from "../../mcp/catalog.mjs";

test("an area with no 'per' beside it is the area, not a coverage per item", () => {
  const rows = [{ d: "area_ft2", l: "Net cavity area", k: "number", u: "ft2" }, { d: "coverage_per_batt", l: "Coverage per batt", k: "number", u: "ft2" },
    { d: "coverage_per_bag", l: "Coverage per bag", k: "number", u: "ft2" }];
  assert.deepEqual(queryFill("how many rolls of insulation for 500 square feet", rows).filled, { area_ft2: "500" });
  const f = queryFill("500 sq ft of wall at 40 sq ft per bag", rows).filled;
  assert.equal(f.area_ft2, "500");
  assert.equal(f.coverage_per_bag, "40");
});

test("a nominal 2x12 fills dressed boxes with 1.5 x 11.25 in, and a timber is left alone", () => {
  const rows = [{ d: "thickness_in", l: "Dressed thickness", k: "number", u: "in" }, { d: "width_in", l: "Dressed width", k: "number", u: "in" },
    { d: "length_ft", l: "Length", k: "number", u: "ft" }];
  const f = queryFill("how much does a 20 foot 2x12 weigh", rows).filled;
  assert.equal(f.thickness_in, "1.5");
  assert.equal(f.width_in, "11.25");
  assert.equal(f.length_ft, "20");
  const timber = queryFill("weight of a 6x8 beam", rows).filled;
  assert.equal(timber.thickness_in, undefined);
  assert.equal(timber.width_in, undefined);
});

test("fencing an A by B yard fills the fence run with its perimeter", () => {
  const rows = [{ d: "length_ft", l: "Fence run", k: "number", u: "ft" }, { d: "post_spacing_ft", l: "Post spacing", k: "number", u: "ft" }];
  assert.equal(queryFill("how many feet of fence for a 100 by 50 yard", rows, { name: "Fence Estimate" }).filled.length_ft, "300");
  assert.equal(queryFill("fence a 60x40 backyard", rows, { name: "Fence Estimate" }).filled.length_ft, "200");
});

test("door: everyday phrasings reach their calculators", async () => {
  const drum = await answerQuery({ query: "how heavy is a 55 gallon drum of water" });
  assert.equal(drum.status, "OK");
  assert.equal(drum.id, "liquid-weight");
  assert.equal(Number(drum.inputs.gallons), 55);
  for (const [q, id] of [["how many 60 lb bags of concrete for 10 post holes", "post-hole-concrete"],
    ["how much does a 20 foot 2x12 weigh", "lumber-weight"], ["how many feet of fence for a 100 by 50 yard", "fence-estimate"],
    ["how many rolls of insulation for 500 square feet", "insulation-batt-coverage"]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, id, q);
    assert.notEqual(r.status, "NO_MATCH", q);
  }
});
