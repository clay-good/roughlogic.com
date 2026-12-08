// "WHAT SIZE GENERATOR TO RUN A 3500 WATT AC" (2026-12-08): one load's running
// watts and its starting watts size the generator. A motor load written
// without its starting watts is asked for, since the surge is what sizes it;
// a heating or lighting load starts at its running watts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a generator for one load, with its starting watts", async () => {
  for (const [q, run, start] of [
    ["generator for a 3500 watt ac with 9000 starting watts", 3500, 9000],
    ["generator size for 2.5 kw running and 6 kw surge", 2500, 6000],
    ["generator to run a sump pump 800 watts starting 2000 watts", 800, 2000],
    ["generator for 3,500 running watts and 9,000 surge watts", 3500, 9000],
    ["what size generator for a 1500 watt space heater", 1500, 1500],
  ]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "generator-sizing", q);
    assert.equal(r.result.running_W, run, q);
    assert.equal(r.result.surge_W, start, q);
  }
});

test("door: a motor load without its starting watts is asked for, not guessed", async () => {
  const r = await answerQuery({ query: "what size generator to run a 3500 watt ac" });
  assert.equal(r.status, "MISSING_INPUTS");
  assert.equal(r.id, "generator-sizing");
  assert.equal(r.inputs.running_watts, 3500);
  assert.deepEqual(r.missing.map((m) => m.key), ["starting_watts"]);
  // A fuel or wiring question about a generator is not routed here.
  assert.notEqual((await answerQuery({ query: "what wire size for a 7500 watt generator" })).status, "MISSING_INPUTS");
});
