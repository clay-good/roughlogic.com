// EVERYDAY QUESTIONS, BATCH 48 (2026-12-08): a bare sum that grows or is
// borrowed for a car, a room's ceiling height, and filling a pool at a known
// flow or from a bucket test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a bare sum before a money verb or a kind of loan is the principal", async () => {
  const grow = await answerQuery({ query: "how much will 25000 grow at 7 percent for 20 years" });
  assert.equal(grow.id, "compound-interest");
  assert.equal(Number(grow.inputs.principal), 25000);
  assert.ok(!grow.unread);
  const car = await answerQuery({ query: "what is the monthly payment on a 30000 car loan at 6 percent for 60 months" });
  assert.equal(car.id, "loan-payment");
  assert.deepEqual([car.inputs.principal, car.inputs.apr_percent, car.inputs.term_months].map(Number), [30000, 6, 60]);
});

test("door: a room's ceiling height is its wall height for paint", async () => {
  const r = await answerQuery({ query: "how many gallons of paint for a 12x14 room with 8 ft ceilings" });
  assert.equal(r.id, "paint-coverage");
  assert.deepEqual([r.inputs.room_length_ft, r.inputs.room_width_ft, r.inputs.wall_height_ft].map(Number), [12, 14, 8]);
});

test("door: filling a pool at a known flow, or from a timed bucket", async () => {
  const known = await answerQuery({ query: "how long to fill a 500 gallon tank at 5 gpm" });
  assert.equal(known.id, "hose-fill-time");
  assert.deepEqual([known.inputs.volume_gal, known.inputs.known_gpm].map(Number), [500, 5]);
  assert.equal(known.result.minutes, 100);
  const bucket = await answerQuery({ query: "how long to fill a 15000 gallon pool with a hose that fills a 5 gallon bucket in 40 seconds" });
  assert.equal(bucket.id, "hose-fill-time");
  // 5 gal / 40 s x 60 = 7.5 gpm; 15,000 / 7.5 = 2,000 min.
  assert.equal(bucket.result.flow_gpm, 7.5);
  assert.equal(bucket.result.minutes, 2000);
});
