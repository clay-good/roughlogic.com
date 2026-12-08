// EVERYDAY QUESTIONS, BATCH 51 (2026-12-08): blocks for a wall, a wall by its
// sides, baseboard for a room, an attic's plan, a pipe's flow in gallons per
// minute, a span written before its word, a yard of concrete, roofing squares,
// a fence named before its length, a battery's amp-hours and a deck to stain.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { queryFill } from "../../query-fill.js";

test("door: blocks for a wall are standard 8x8x16 CMU over the wall's area", async () => {
  const r = await answerQuery({ query: "how many blocks for a 40 ft wall 4 ft high" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "masonry-count");
  assert.equal(Number(r.inputs.wall_area_ft2), 160);
  assert.equal(r.inputs.unit_type, "cmu_8x8x16");
});

test("door: a 10x8 wall is 80 sq ft of wall, and a 2x6 wall is still lumber", async () => {
  const r = await answerQuery({ query: "how many bricks for a 10x8 wall" });
  assert.equal(r.id, "masonry-count");
  assert.equal(Number(r.inputs.wall_area_ft2), 80);
  const rows = [{ d: "wall_area_ft2", l: "Wall area", k: "number", u: "ft2", r: 1 }];
  assert.equal(queryFill("2x6 wall", rows).filled.wall_area_ft2, undefined);
});

test("door: baseboard for a room is its perimeter", async () => {
  const r = await answerQuery({ query: "how many feet of baseboard for a 12x14 room" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "trim-linear-footage");
  assert.equal(r.inputs.perimeter_ft, 52);
});

test("door: an attic's plan is the batt area", async () => {
  const r = await answerQuery({ query: "how many rolls of insulation for a 20x30 attic" });
  assert.equal(r.id, "insulation-batt-coverage");
  assert.equal(Number(r.inputs.area_ft2), 600);
});

test("door: gallons per minute from a pipe asks for its most flow", async () => {
  const r = await answerQuery({ query: "how many gallons per minute from a 3/4 inch pipe" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "pipe-velocity");
  assert.equal(r.inputs.mode, "max-flow-for-velocity");
  assert.equal(r.inputs.diameter_in, 0.75);
});

test("query-fill: a 12 ft span names the span box", async () => {
  const rows = [
    { d: "header_span_ft", l: "Header clear span", k: "number", u: "ft", r: 1 },
    { d: "tributary_width_ft", l: "Tributary width", k: "number", u: "ft", r: 1 },
  ];
  assert.deepEqual(queryFill("what size header for a 12 ft span", rows).filled, { header_span_ft: "12" });
});

test("door: a yard of concrete, and roofing squares", async () => {
  const c = await answerQuery({ query: "how much does a yard of concrete weigh" });
  assert.equal(c.status, "OK");
  assert.equal(c.id, "concrete-weight");
  assert.equal(c.inputs.cubic_yards, 1);
  const s = await answerQuery({ query: "how many shingles bundles for 30 squares" });
  assert.equal(s.status, "OK");
  assert.equal(s.id, "roofing-squares");
  assert.equal(s.inputs.roof_area_ft2, 3000);
});

test("door: a fence named first and its length last; a battery's amp-hours", async () => {
  const f = await answerQuery({ query: "how many fence pickets for 50 feet" });
  assert.equal(f.id, "fence-estimate");
  assert.equal(Number(f.inputs.length_ft), 50);
  const b = await answerQuery({ query: "how long will a 100ah battery run a 50 watt load" });
  assert.equal(b.id, "battery-runtime");
  assert.deepEqual([b.inputs.amp_hours, b.inputs.load_W].map(Number), [100, 50]);
});

test("door: stain for a deck covers the deck, not a room's walls", async () => {
  const r = await answerQuery({ query: "how much stain for a 12x16 deck" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "paint-coverage");
  assert.equal(r.inputs.area_ft2, 192);
  assert.equal(r.inputs.room_length_ft ?? null, null);
});

test("door: watts from amps and volts, with the 5,000 W example left out", async () => {
  const r = await answerQuery({ query: "how many watts does a 12 amp vacuum use at 120 volts" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "amps-watts-kva");
  // 12 A x 120 V x pf 1 = 1,440 W.
  assert.equal(r.result.watts, 1440);
});
