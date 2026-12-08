// "HOW MUCH WATER DOES A 3/4 INCH PIPE FLOW" ANSWERS (2026-12-08): a question
// asking for a pipe's most flow picks Pipe Velocity's max-flow mode, the answer
// is captioned, and a size that is a listed nominal also gets its bore's flow.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { computePipeVelocity } from "../../calc-plumbing.js";

test("door: a pipe's most flow at its velocity ceiling", async () => {
  for (const [q, d, mat] of [
    ["how much water does a 3/4 inch pipe flow", 0.75, "copper"],
    ["max gpm for a 3/4 inch copper pipe", 0.75, "copper"],
    ["how many gpm through a 1 inch pex pipe", 1, "pex"],
  ]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "pipe-velocity", q);
    assert.equal(r.inputs.mode, "max-flow-for-velocity", q);
    assert.equal(Number(r.inputs.diameter_in), d, q);
    assert.equal(r.result.material, mat, q);
    assert.ok(r.outputs.some((o) => o.key === "max_flow_gpm" && o.label === "Max flow"), q);
  }
  // Asking for a size or a velocity keeps those modes.
  assert.equal((await answerQuery({ query: "what pipe size for 10 gpm" })).inputs.mode, "size-for-flow");
  assert.equal((await answerQuery({ query: "velocity of 10 gpm in a 1 inch pipe" })).inputs.mode, "velocity-from-flow");
});

test("pipe-velocity: a nominal size names its bore's flow too", () => {
  // v = 0.4085 gpm / d^2, so gpm = v d^2 / 0.4085; Type L 3/4 copper bore 0.785 in.
  const r = computePipeVelocity({ mode: "max-flow-for-velocity", diameter_in: 0.75 });
  assert.ok(Math.abs(r.max_flow_gpm - 5 * 0.75 * 0.75 / 0.4085) < 1e-9);
  assert.ok(r.notes.some((n) => n.includes("bore is 0.785 in: 7.54 gpm")));
  // An actual bore is not a nominal size: no second reading.
  assert.equal(computePipeVelocity({ mode: "max-flow-for-velocity", diameter_in: 0.785 }).notes.length, 1);
});
