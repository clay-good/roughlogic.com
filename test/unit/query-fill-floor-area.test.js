// AN UNNAMED AREA IS THE FLOOR WHEN NOTHING SAYS OTHERWISE (2026-12-08).
//
// "how many tons of ac for 2000 square feet" filled nothing: manual-j-cooling
// asks for four areas (floor, wall, window, ceiling), and a quantity that fits
// several same-unit fields is never guessed. But a bare "2000 square feet" for
// a house is its floor area, unless the question mentions walls, ceilings,
// windows, glass or the roof.
import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";

const num = (d, l, u) => ({ d, l, k: "number", u });
const rows = [num("floor_area_ft2", "Floor area", "ft2"), num("wall_area_ft2", "Above-grade wall area", "ft2"),
  num("window_area_ft2", "Window area", "ft2"), num("ceiling_area_ft2", "Ceiling area", "ft2")];

test("an unnamed square footage fills the one floor-area field", () => {
  assert.equal(queryFill("how many tons of ac for 2000 square feet", rows).filled.floor_area_ft2, "2000");
  assert.equal(queryFill("ac for a 2000 sq ft house", rows).filled.floor_area_ft2, "2000");
});

test("...but not when the question is about another surface", () => {
  assert.equal(queryFill("cooling load with 300 square feet of windows", rows).filled.floor_area_ft2, undefined);
  assert.equal(queryFill("2000 square feet of wall", rows).filled.floor_area_ft2, undefined);
});

test("...and not when two fields both say floor", () => {
  const two = [num("a", "Floor area, first floor", "ft2"), num("b", "Floor area, second floor", "ft2")];
  assert.deepEqual(queryFill("2000 square feet", two).filled, {});
});

test("labels: 'US gallons' is a gallon unit, so liquid-weight takes '20 gallons'", async () => {
  const { unitFromLabel } = await import("../../field-units.js");
  assert.equal(unitFromLabel("Volume (US gallons)"), "gal");
  assert.equal(unitFromLabel("Volume (US gal)"), "gal");
});
