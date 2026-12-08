// EVERYDAY QUESTIONS, BATCH 69 (2026-12-08): a figure before a unit
// abbreviation no longer hides the curated phrase it sits inside.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: 'what size pipe for 10 gpm' sizes the pipe for that flow", async () => {
  const r = await answerQuery({ query: "what size pipe for 10 gpm" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "pipe-velocity");
  assert.equal(r.inputs.flow_gpm, 10);
  assert.equal(r.inputs.mode, "size-for-flow");
  assert.ok(r.result.nominal_size_in > 0);
});

test("door: the material named in the question is read with it", async () => {
  const r = await answerQuery({ query: "what size pipe for 10 gpm of pex" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "pipe-velocity");
  assert.equal(r.inputs.material, "pex");
});
