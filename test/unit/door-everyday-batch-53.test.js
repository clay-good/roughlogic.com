// EVERYDAY QUESTIONS, BATCH 53 (2026-12-08): water by the cubic foot and the
// gallon, a wall by its two sides, a pipe's volume per foot, and temperature
// boxes that refused a weight once their labels said °F.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { queryFill } from "../../query-fill.js";

test("door: water by the cubic foot converts to gallons after 'how much does'", async () => {
  const one = await answerQuery({ query: "how much does a cubic foot of water weigh" });
  assert.equal(one.status, "OK");
  assert.equal(one.id, "liquid-weight");
  assert.ok(Math.abs(one.inputs.gallons - 7.48051948052) < 1e-9);
  const two = await answerQuery({ query: "how much does 2 cubic feet of water weigh" });
  assert.equal(two.id, "liquid-weight");
  assert.ok(Math.abs(two.inputs.gallons - 2 * 7.48051948052) < 1e-8);
  const gal = await answerQuery({ query: "how much does a gallon of water weigh" });
  assert.equal(gal.status, "OK");
  assert.equal(gal.inputs.gallons, 1);
});

test("door: a wall by its two sides is its area", async () => {
  const paint = await answerQuery({ query: "how much paint for a 10 ft by 8 ft wall" });
  assert.equal(paint.status, "OK");
  assert.equal(paint.id, "paint-coverage");
  assert.equal(paint.inputs.area_ft2, 80);
  const tile = await answerQuery({ query: "how much tile for a 5x8 shower wall" });
  assert.equal(tile.id, "tile-count");
  assert.equal(Number(tile.inputs.area_ft2), 40);
  assert.equal(tile.inputs.tile_width_in, undefined);
});

test("door: a pipe's water per foot is one foot of it", async () => {
  const r = await answerQuery({ query: "how many gallons of water in a 4 inch pipe per foot" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "pipe-volume");
  assert.equal(r.inputs.length_ft, 1);
  assert.equal(r.inputs.nominal_size, "4");
});

test("query-fill: a temperature box labelled °F refuses a weight", () => {
  const rows = [{ d: "thaw_point_f", l: "Thaw point", k: "number", u: "degf" }];
  assert.deepEqual(queryFill("how long to thaw a 20 lb turkey", rows).filled, {});
});

test("field-units: a unit with a note after its parenthesis is still the unit", async () => {
  const { unitFromLabel } = await import("../../field-units.js");
  assert.equal(unitFromLabel("Wind span (ft) -- half the span each side"), "ft");
  assert.equal(unitFromLabel("Per-cup capacity (lb): holding capacity"), "lb");
  assert.equal(unitFromLabel("Hoist STALL load (lb, 0 if unknown; 1926.451(a)(2) checks 1.5x it)"), "lb");
  assert.equal(unitFromLabel("Unbraced length lu (in) - Ke is applied below"), "in");
  // A single letter stays unread: "(g)" is gravity, "(A)" a table clause.
  assert.equal(unitFromLabel("SD1, 1-second (g) -- optional"), null);
  assert.equal(unitFromLabel("Largest motor (W) [+25% adder]"), null);
});
