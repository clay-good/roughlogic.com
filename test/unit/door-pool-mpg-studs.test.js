// 2026-12-08 door probe batch: pool depths, a fill-up's miles and gallons,
// and studs for a wall written as "2x4".
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("a pool depth with no shallow end is both ends; a range is the two ends", async () => {
  const one = await answerQuery({ query: "how many gallons in a 10x20 pool 5 ft deep" });
  assert.equal(one.status, "OK");
  assert.equal(one.id, "pool-volume");
  assert.deepEqual([one.inputs.shallow_ft, one.inputs.deep_ft], [5, 5]);
  const range = await answerQuery({ query: "pool volume 16 by 32, 3 to 8 ft deep" });
  assert.deepEqual([range.inputs.shallow_ft, range.inputs.deep_ft], [3, 8]);
  const ends = await answerQuery({ query: "16 by 32 pool shallow end 3 ft deep end 8 ft" });
  assert.deepEqual([ends.inputs.shallow_ft, ends.inputs.deep_ft], [3, 8]);
});

test("miles and gallons fill a fill-up's mpg", async () => {
  const r = await answerQuery({ query: "miles per gallon 300 miles 10 gallons" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "fuel-economy-fillup");
  assert.equal(r.result.mpg, 30);
});

test("how many 2x4 for a wall is a stud takeoff", async () => {
  const r = await answerQuery({ query: "how many 2x4 for a 12 ft wall" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "wood-stud-wall-takeoff");
  assert.equal(r.inputs.wall_length_ft, 12);
});
