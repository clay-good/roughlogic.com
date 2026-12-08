// A CIRCLE'S AREA FROM ITS DIAMETER (2026-12-08).
//
// computeArea took its dimensions through a rest element, so describe named
// none of them and the door filled none: "square footage of a circle with a
// diameter of 12 feet" ran with no radius and answered OK with 0 sq ft. The
// dimensions are now named parameters, a shape with a missing dimension is
// refused, a diameter fills a radius box with half of it, and "round",
// "diameter" or "radius" picks the circle a shape dropdown offers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeArea } from "../../calc-construction.js";
import { answerQuery, describe } from "../../mcp/catalog.mjs";

test("computeArea refuses a shape whose dimensions are missing", () => {
  assert.match(computeArea({ shape: "circle" }).error, /radius/);
  assert.match(computeArea({ shape: "triangle", base_ft: 4 }).error, /height/);
  assert.equal(computeArea({ shape: "rectangle", length_ft: 10, width_ft: 12 }).area_ft2, 120);
});

test("describe names every shape dimension", async () => {
  const keys = (await describe({ id: "square-footage" })).inputs.map((f) => f.key || f.name);
  for (const k of ["length_ft", "width_ft", "base_ft", "height_ft", "base1_ft", "base2_ft", "radius_ft"]) assert.ok(keys.includes(k), k);
});

test("door: a circle by its diameter", async () => {
  for (const [q, area] of [["what is the area of a circle with a 10 foot diameter", Math.PI * 25],
    ["square footage of a circle with a diameter of 12 feet", Math.PI * 36], ["sq ft of a round patio 16 ft diameter", Math.PI * 64]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.inputs.shape, "circle", q);
    assert.ok(Math.abs(r.result.area_ft2 - area) < 1e-9, q);
  }
});

test("door: the chosen shape decides which boxes a value can land in", async () => {
  const tri = await answerQuery({ query: "area of a triangle base 10 ft height 6 ft" });
  assert.equal(tri.status, "OK");
  assert.equal(tri.id, "square-footage");
  assert.equal(tri.result.area_ft2, 30);
  const trap = await answerQuery({ query: "area of a trapezoid with bases 4 ft and 6 ft and height 3 ft" });
  assert.equal(trap.status, "OK");
  assert.equal(trap.result.area_ft2, 15);
  // concrete's footing and stem boxes are not drawn for a slab, so "4 in
  // thick" has one thickness to fill.
  const slab = await answerQuery({ query: "concrete for a 10 by 12 slab 4 in thick" });
  assert.equal(slab.status, "OK");
  assert.equal(slab.result.cubic_feet, 40);
});

test("activeRows keeps a box only under the options that draw it", async () => {
  const { activeRows } = await import("../../query-fill.js");
  const rows = [{ d: "shape", k: "select", o: ["rectangle", "circle"] },
    { d: "length_ft", w: ["shape", ["rectangle"], "rectangle"] }, { d: "radius_ft", w: ["shape", ["circle"], "rectangle"] }];
  assert.deepEqual(activeRows(rows, {}).map((r) => r.d), ["shape", "length_ft"]);
  assert.deepEqual(activeRows(rows, { shape: "circle" }).map((r) => r.d), ["shape", "radius_ft"]);
});
