// "HOW LONG TO THAW A 20 LB TURKEY" ANSWERS (spec-v2051, 2026-12-08): a turkey
// question with a weight goes to Turkey Thawing Time, not the Plank model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a turkey's weight gives the USDA thawing time", async () => {
  for (const [q, w] of [["how long to thaw a 20 lb turkey", 20], ["how long to defrost a 15 pound turkey in the fridge", 15], ["how long does it take to thaw a 22 pound turkey", 22]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "turkey-thaw-time", q);
    assert.equal(r.inputs.weight_lb, w, q);
  }
  const r = await answerQuery({ query: "how long to thaw a 20 lb turkey" });
  assert.equal(r.result.cold_water_hours, 10);
});

test("door: a turkey question without a weight asks for it", async () => {
  const r = await answerQuery({ query: "turkey thaw time" });
  assert.equal(r.id, "turkey-thaw-time");
  assert.notEqual(r.status, "OK");
});
