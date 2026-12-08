// EVERYDAY QUESTIONS, BATCH 59 (2026-12-08): a triangle by two sides and the
// included angle, and labels written back to back without a comma.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { queryFill } from "../../query-fill.js";

test("door: two sides and the included angle reach the SAS solver", async () => {
  const r = await answerQuery({ query: "solve a triangle with sides 3 and 4 and included angle 90" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "triangle-sas");
  assert.deepEqual([r.inputs.side_a, r.inputs.side_b, r.inputs.included_angle_deg], [3, 4, 90]);
  assert.ok(Math.abs(r.result.side_c - 5) < 1e-9);
});

test("fill: 'side a 7 side b 9' fills both sides without a comma", () => {
  const rows = [
    { d: "angle_a_deg", l: "Angle A", k: "number", u: "deg", r: 1 },
    { d: "side_a", l: "Side a", k: "number", r: 1 },
    { d: "side_b", l: "Side b", k: "number", r: 1 },
  ];
  assert.deepEqual(queryFill("side a 7 side b 9 angle a 40", rows).filled, { side_a: "7", side_b: "9", angle_a_deg: "40" });
});
