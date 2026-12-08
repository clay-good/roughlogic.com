// spec-v2030 weed-fabric-edging, authored from the layout arithmetic, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeWeedFabricEdging } from "../../calc-farmproduction.js";

test("weed-fabric-edging: overlapping strips, whole strips per roll, staples, edging", () => {
  // 20 x 6 ft bed, 3 ft fabric lapped 0.5 ft: (6 - 0.5) / (3 - 0.5) = 2.2 -> 3 strips of 20 ft.
  const r = computeWeedFabricEdging({});
  assert.equal(r.strips, 3);
  // 3 x 3 ft lapped twice by 0.5 ft covers 8 ft; 2 ft over the 6 ft bed is trimmed or tucked.
  assert.equal(r.covered_width_ft, 8);
  assert.equal(r.trim_width_ft, 2);
  assert.equal(r.fabric_length_ft, 60);
  assert.equal(r.fabric_area_ft2, 180);
  // A 50 ft roll holds 2 whole 20 ft strips: 3 strips need 2 rolls.
  assert.equal(r.rolls, 2);
  // Perimeter 52 ft / 2 = 26 edge staples; 2 seams x (20 / 2 + 1) = 22 seam staples.
  assert.equal(r.staples, 48);
  assert.equal(r.perimeter_ft, 52);
  assert.equal(r.edging_pieces, 3);
});

test("weed-fabric-edging: a bed no wider than the roll is one strip; a strip longer than a roll is spliced", () => {
  assert.equal(computeWeedFabricEdging({ width_ft: 3 }).strips, 1);
  // 80 ft strips exceed a 50 ft roll: 3 x 80 = 240 ft / 50 = 4.8 -> 5 rolls.
  assert.equal(computeWeedFabricEdging({ length_ft: 80 }).rolls, 5);
});
