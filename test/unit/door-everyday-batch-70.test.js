// EVERYDAY QUESTIONS, BATCH 70 (2026-12-08): a circle or sphere read from its
// radius, and a circle's area read from the diameter the reader gave.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a circle's radius answers from the Geometry Pack", async () => {
  const r = await answerQuery({ query: "what is the area of a circle radius 10" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "geometry");
  assert.equal(r.inputs.radius, 10);
  assert.ok(Math.abs(r.result.area - Math.PI * 100) < 1e-9);
});

test("door: a sphere is not read as a circle", async () => {
  const r = await answerQuery({ query: "volume of a sphere with radius 5" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "geometry");
  assert.equal(r.inputs.shape, "sphere");
  assert.equal(r.inputs.radius, 5);
});

test("door: a circle's diameter is halved into the radius it asks for", async () => {
  const r = await answerQuery({ query: "what is the area of a 20 foot diameter circle" });
  assert.equal(r.status, "OK");
  assert.equal(r.inputs.shape, "circle");
  assert.equal(r.inputs.radius_ft, 10);
  assert.ok(Math.abs(r.result.area_ft2 - Math.PI * 100) < 1e-6, JSON.stringify(r.result).slice(0, 120));
});

test("door: a column's diameter is still a diameter", async () => {
  const r = await answerQuery({ query: "concrete for a 20 inch diameter column 8 feet tall" });
  assert.equal(r.id, "concrete");
  assert.equal(r.inputs.diameter_in, 20);
});
