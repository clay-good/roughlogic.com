import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// The question-frame sweep, last pass (2026-12-09). "pipe size for" targeted
// pipe-velocity, so a GAS line was answered by a liquid calculation: that tile
// is v = 0.4085 x gpm / d^2 with a copper erosion-corrosion verdict, and it was
// asking a gas question for gallons per minute. gas-pipe-sizing is BTU capacity
// by pipe size, length and gas type.
test("a gas line is sized by BTU capacity, not by water velocity", async () => {
  for (const q of ["pipe size for a gas line", "pipe size for gas", "what size pipe for a gas line", "what size gas line for a furnace"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "gas-pipe-sizing", `${q} reached ${r.id}`);
    assert.equal(r.inputs?.flow_gpm, undefined, `${q} was asked for gallons per minute`);
  }
});

test("water, drain and the velocity check itself are untouched", async () => {
  for (const q of ["pipe size for a water line", "pipe size for a drain"]) {
    assert.equal((await answerQuery({ query: q })).id, "pipe-sizing", q);
  }
  for (const q of ["pipe velocity", "erosion corrosion copper"]) {
    assert.equal((await answerQuery({ query: q })).id, "pipe-velocity", q);
  }
});
