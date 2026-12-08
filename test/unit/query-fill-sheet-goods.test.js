// SHEET GOODS ARE MEASURED IN FEET (2026-12-08).
//
// "how much does a 4 by 8 sheet of 3/4 plywood weigh" filled sheets = 8 and
// answered OK with 552 lb: the 8 of the sheet's size was read as a count of
// sheets. "a 4x8 sheet" became 4 in x 8 in, the nominal-lumber reading, and
// filled 0.33 x 0.67 ft. And "3/4 plywood" reached no thickness field. On a
// tile that asks for a sheet's width and length in feet, "A by B sheet" (or
// AxB) is that sheet's size; on one with a panel thickness, a fraction before
// plywood/OSB/MDF/particleboard is the thickness in inches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

const num = (d, l, u) => ({ d, l, k: "number", u });
const rows = [num("thickness_in", "Panel thickness", "in"), num("density_pcf", "Panel density"), num("sheets", "Number of sheets"),
  num("sheet_width_ft", "Sheet width", "ft"), num("sheet_length_ft", "Sheet length", "ft")];

test("'a 4 by 8 sheet of 3/4 plywood' is a 4 x 8 ft sheet, 0.75 in thick, not 8 sheets", () => {
  for (const q of ["how much does a 4 by 8 sheet of 3/4 plywood weigh", "how much does a 4x8 sheet of 3/4 plywood weigh"]) {
    const f = queryFill(q, rows).filled;
    assert.equal(f.sheet_width_ft, "4", q);
    assert.equal(f.sheet_length_ft, "8", q);
    assert.equal(f.thickness_in, "0.75", q);
    assert.equal(f.sheets, undefined, q);
  }
});

test("a count of sheets still fills the count", () => {
  const f = queryFill("weight of 10 sheets of 3/4 plywood", rows).filled;
  assert.equal(f.sheets, "10");
  assert.equal(f.thickness_in, "0.75");
});

test("a 2x4 is still nominal lumber on a tile with no sheet fields", () => {
  const lumber = [num("nominal_width_in", "Nominal width", "in"), num("nominal_depth_in", "Nominal depth", "in")];
  const f = queryFill("a 2x4 sheet", lumber).filled;
  assert.equal(f.nominal_width_in, "2");
});
