// Drywall fastener takeoff (GA-216 screw count): value-pin (calc-construction.js).
//
// computeDrywallFastenerTakeoff counts field screws: studs per sheet =
// floor(sheet width x 12 / stud spacing) + 1, screws per stud = ceil(sheet length
// x 12 / field spacing) + 1 (both fence-post counts, +1 for the closing member),
// screws per sheet = the product, total = sheets x screws per sheet. Only the
// generic sweeps drove it. The fence-post geometry is authored here from first
// principles, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDrywallFastenerTakeoff } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Studs per sheet = floor(width x 12 / stud spacing) + 1 (fence-post)", () => {
  const r = computeDrywallFastenerTakeoff({ sheets: 100, sheet_length_ft: 8, sheet_width_ft: 4, stud_spacing_in: 16, field_screw_spacing_in: 12 });
  assert.equal(r.studs_per_sheet, Math.floor(4 * 12 / 16) + 1, "floor(48/16) + 1 = 3 + 1 = 4");
  assert.equal(r.studs_per_sheet, 4, "4 studs across a 4 ft sheet at 16 in o.c.");
});

test("Screws per stud = ceil(length x 12 / field spacing) + 1", () => {
  const r = computeDrywallFastenerTakeoff({ sheets: 100, sheet_length_ft: 8, sheet_width_ft: 4, stud_spacing_in: 16, field_screw_spacing_in: 12 });
  assert.equal(r.screws_per_stud, Math.ceil(8 * 12 / 12) + 1, "ceil(96/12) + 1 = 8 + 1 = 9");
  assert.equal(r.screws_per_stud, 9, "9 screws up an 8 ft stud at 12 in");
});

test("Screws per sheet = studs x screws per stud; total = sheets x that", () => {
  const r = computeDrywallFastenerTakeoff({ sheets: 100, sheet_length_ft: 8, sheet_width_ft: 4, stud_spacing_in: 16, field_screw_spacing_in: 12 });
  assert.equal(r.screws_per_sheet, 4 * 9, "4 x 9 = 36 screws per sheet");
  assert.equal(r.screws_per_sheet, 36, "36 per sheet");
  assert.equal(r.total_screws, 100 * 36, "100 sheets x 36 = 3,600");
  assert.equal(r.total_screws, 3600, "3,600 screws");
});

test("The fence-post +1 matters: a tighter field spacing adds a row", () => {
  const twelve = computeDrywallFastenerTakeoff({ sheets: 1, sheet_length_ft: 8, sheet_width_ft: 4, stud_spacing_in: 16, field_screw_spacing_in: 12 });
  assert.equal(twelve.screws_per_stud, 9, "12 in field -> 9 per stud");
  const eight = computeDrywallFastenerTakeoff({ sheets: 1, sheet_length_ft: 8, sheet_width_ft: 4, stud_spacing_in: 16, field_screw_spacing_in: 8 });
  assert.equal(eight.screws_per_stud, Math.ceil(96 / 8) + 1, "ceil(96/8) + 1 = 12 + 1 = 13");
  assert.equal(eight.screws_per_stud, 13, "tighter 8 in field -> 13 per stud");
});

test("Closer stud spacing puts more studs under a sheet", () => {
  const sixteen = computeDrywallFastenerTakeoff({ sheets: 1, sheet_length_ft: 8, sheet_width_ft: 4, stud_spacing_in: 16, field_screw_spacing_in: 12 });
  assert.equal(sixteen.studs_per_sheet, 4, "16 in o.c. -> 4 studs");
  const twentyfour = computeDrywallFastenerTakeoff({ sheets: 1, sheet_length_ft: 8, sheet_width_ft: 4, stud_spacing_in: 24, field_screw_spacing_in: 12 });
  assert.equal(twentyfour.studs_per_sheet, Math.floor(48 / 24) + 1, "floor(48/24) + 1 = 3 studs at 24 in o.c.");
  assert.equal(twentyfour.studs_per_sheet, 3, "3 studs");
});

test("Totals scale with the sheet count", () => {
  const base = computeDrywallFastenerTakeoff({ sheets: 100, sheet_length_ft: 8, sheet_width_ft: 4, stud_spacing_in: 16, field_screw_spacing_in: 12 });
  const dbl = computeDrywallFastenerTakeoff({ sheets: 200, sheet_length_ft: 8, sheet_width_ft: 4, stud_spacing_in: 16, field_screw_spacing_in: 12 });
  assert.equal(dbl.total_screws, 2 * base.total_screws, "double the sheets, double the screws");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeDrywallFastenerTakeoff({ sheets: 0 }).error, "zero sheets refused");
  assert.ok(computeDrywallFastenerTakeoff({ sheets: 100, sheet_width_ft: 0 }).error, "zero width refused");
  assert.ok(computeDrywallFastenerTakeoff({ sheets: 100, stud_spacing_in: 0 }).error, "zero stud spacing refused");
  assert.ok(computeDrywallFastenerTakeoff({ sheets: 100, field_screw_spacing_in: 0 }).error, "zero field spacing refused");
});
