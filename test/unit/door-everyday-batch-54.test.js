// EVERYDAY QUESTIONS, BATCH 54 (2026-12-08): a gutter's length beside its
// hanger spacing, a shed or room by its two sides, a bed by length and width
// in words, and lawn, lime and water-heater phrasings the search had missed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: feet of gutter is the eave length, not the hanger spacing", async () => {
  const r = await answerQuery({ query: "how many downspouts for 80 feet of gutter" });
  assert.equal(r.id, "gutter-downspout-takeoff");
  assert.equal(Number(r.inputs.eave_length_ft), 80);
});

test("door: gravel under a shed reads the shed's area", async () => {
  const r = await answerQuery({ query: "how much gravel under a 10x12 shed" });
  assert.equal(r.id, "mulch-topsoil-volume");
  assert.equal(Number(r.inputs.area_ft2), 120);
});

test("door: a bed's length and width in words, either order", async () => {
  for (const q of ["how many yards of mulch for a 3 ft wide bed 50 feet long", "how many yards of mulch for a bed 50 ft long and 3 ft wide"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "mulch-topsoil-volume", q);
    assert.equal(Number(r.inputs.area_ft2), 150, q);
  }
});

test("door: lawn seed by the acre and lime by the square foot", async () => {
  const seed = await answerQuery({ query: "how many pounds of grass seed for an acre" });
  assert.equal(seed.id, "lawn-seed-rate");
  assert.equal(Number(seed.inputs.area_ft2), 43560);
  assert.equal(seed.status, "OK");
  const lime = await answerQuery({ query: "how much lime for 5000 sq ft" });
  assert.equal(lime.id, "lime-rate");
  assert.equal(Number(lime.inputs.area_ft2), 5000);
});

test("door: a water heater's heat-up time reaches the recovery calculator", async () => {
  const r = await answerQuery({ query: "how long to heat a water heater" });
  assert.equal(r.id, "water-heater-recovery");
});

test("door: a garage by its two sides is the floor area among several areas", async () => {
  const r = await answerQuery({ query: "how many btu to heat a 20x20 garage" });
  assert.equal(r.id, "manual-j-heating");
  assert.equal(Number(r.inputs.floor_area_ft2), 400);
  assert.equal(r.inputs.wall_area_ft2, undefined);
  assert.equal(r.inputs.ceiling_area_ft2, undefined);
});
