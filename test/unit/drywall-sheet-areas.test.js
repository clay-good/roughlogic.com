// Drywall sheet areas: geometry value-pin + sheet-count link (calc-construction.js).
//
// SHEET_AREAS_FT2 is the face area of each standard gypsum-board sheet, which
// computeDrywall divides the wall/ceiling area by to count sheets. The mutation
// screen (docs/table-mutation-screen.md) found it held by no test. Each area is
// the sheet's width x length, so the values are pinned to that geometry (a
// transcription error breaks the product), and the sheet count is tied back to
// the table.

import { test } from "node:test";
import assert from "node:assert/strict";

import { SHEET_AREAS_FT2, computeDrywall } from "../../calc-construction.js";

test("each sheet area equals its nominal width x length (4x8=32, 4x10=40, 4x12=48 ft^2)", () => {
  assert.equal(SHEET_AREAS_FT2["4x8"], 32);
  assert.equal(SHEET_AREAS_FT2["4x10"], 40);
  assert.equal(SHEET_AREAS_FT2["4x12"], 48);
  // Self-verifying: the area is the product of the two dimensions in the key.
  for (const [size, area] of Object.entries(SHEET_AREAS_FT2)) {
    const [w, l] = size.split("x").map(Number);
    assert.equal(area, w * l, `${size} area = ${w} x ${l}`);
  }
});

test("computeDrywall counts sheets as ceil(area / sheet area) for each size", () => {
  // 320 ft^2, no waste: 4x8 -> 10 sheets, 4x10 -> 8, 4x12 -> ceil(320/48)=7.
  const sheets = (sheet_size) => computeDrywall({ wall_area_ft2: 320, ceiling_area_ft2: 0, sheet_size, waste_percent: 0 }).sheets;
  assert.equal(sheets("4x8"), 10, "320 / 32");
  assert.equal(sheets("4x10"), 8, "320 / 40");
  assert.equal(sheets("4x12"), Math.ceil(320 / 48), "320 / 48");
});

test("a larger sheet never needs more sheets for the same area", () => {
  const sheets = (sheet_size) => computeDrywall({ wall_area_ft2: 500, ceiling_area_ft2: 0, sheet_size, waste_percent: 10 }).sheets;
  assert.ok(sheets("4x8") >= sheets("4x10"), "4x8 >= 4x10");
  assert.ok(sheets("4x10") >= sheets("4x12"), "4x10 >= 4x12");
});

test("an unknown sheet size is refused", () => {
  assert.ok(computeDrywall({ wall_area_ft2: 320, sheet_size: "4x16", waste_percent: 0 }).error);
});
