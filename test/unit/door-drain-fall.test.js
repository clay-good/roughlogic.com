// "PIPE SLOPE FOR 40 FT OF DRAIN AT 1/4 INCH PER FOOT" ANSWERS (2026-12-08):
// a written fraction per foot is the slope in in/ft, the footage beside the
// pipe is the run (never the pipe's OD), and a box labelled "optional" is
// left blank instead of being asked for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: drain fall from a run and a slope per foot or percent", async () => {
  for (const [q, run, fall] of [
    ["pipe slope for 40 ft of drain at 1/4 inch per foot", 40, 40 * 0.25 / 12],
    ["drain pipe fall 60 ft at 1/8 inch per foot", 60, 60 * 0.125 / 12],
    ["how much fall in 50 ft of sewer at 2 percent slope", 50, 1],
  ]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "drainage-invert", q);
    assert.equal(r.inputs.run_ft, run, q);
    assert.ok(!r.inputs.pipe_od_in, q);
    assert.ok(Math.abs(r.result.total_fall_ft - fall) < 1e-9, `${q}: ${r.result.total_fall_ft}`);
  }
});
