// 2026-12-08 door probe batch: kitchen measures, an hourly rate, a starting
// amount written bare, linear feet, a bathroom written AxB, and a box whose
// own label says "0 to skip".
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

const ok = async (q, id) => {
  const r = await answerQuery({ query: q });
  assert.equal(r.status, "OK", q);
  assert.equal(r.id, id, q);
  return r;
};

test("cups, tablespoons and teaspoons convert exactly", async () => {
  assert.equal((await ok("how many cups in a gallon", "unit-converter")).result.value, 16);
  assert.ok(Math.abs((await ok("how many tablespoons in a cup", "unit-converter")).result.value - 16) < 1e-9);
  assert.ok(Math.abs((await ok("how many teaspoons in a tablespoon", "unit-converter")).result.value - 3) < 1e-9);
});

test("a bare starting amount, an hourly rate and linear feet are read", async () => {
  assert.equal((await ok("compound interest on 10000 at 5 percent for 10 years", "compound-interest")).inputs.principal, 10000);
  assert.equal((await ok("hourly to salary 25 dollars an hour", "hourly-to-salary")).inputs.hourly_rate, 25);
  const bf = await ok("board feet in 100 linear feet of 1x6", "board-footage");
  assert.deepEqual([bf.inputs.thickness_in, bf.inputs.width_in, bf.inputs.length_ft], [1, 6, 100]);
});

test("a bathroom written AxB is a room, and a '0 to skip' box is not asked for", async () => {
  const fan = await ok("cfm for a 12x12 bathroom fan", "bath-exhaust-fan-sizing");
  assert.deepEqual([fan.inputs.length_ft, fan.inputs.width_ft], [12, 12]);
  const trip = await ok("how long to drive 250 miles at 65 mph", "trip-time-speed");
  assert.ok(Math.abs(trip.result.drive_min - 250 / 65 * 60) < 1e-9);
});
