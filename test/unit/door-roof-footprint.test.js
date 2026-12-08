// "HOW MANY BUNDLES FOR A 30X40 ROOF WITH A 6/12 PITCH" ANSWERS (2026-12-08):
// a roof's sides or a house's area is the plan footprint, which Roofing
// Squares turns into the sloped surface with the pitch factor; an area
// written as the roof's own is the sloped surface itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a roof by its plan sides or a house's area is the footprint", async () => {
  const r = await answerQuery({ query: "how many bundles of shingles for a 30x40 roof with a 6/12 pitch" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "roofing-squares");
  assert.equal(Number(r.inputs.footprint_ft2), 1200);
  assert.equal(Number(r.inputs.pitch_rise), 6);
  assert.ok(Math.abs(r.result.sloped_area_ft2 - 1200 * Math.sqrt(1.25)) < 1e-9);
  const house = await answerQuery({ query: "how many squares is a 2400 sq ft house roof at 4/12" });
  assert.equal(Number(house.inputs.footprint_ft2), 2400);
  assert.ok(!house.inputs.roof_area_ft2);
  const roof = await answerQuery({ query: "shingles for a 1500 sq ft roof 8/12 pitch" });
  assert.equal(Number(roof.inputs.roof_area_ft2), 1500);
  assert.equal(roof.result.sloped_area_ft2, 1500);
});
