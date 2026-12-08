// "HOW MANY SOLAR PANELS TO CHARGE A 100AH BATTERY" ANSWERS (spec-v2052, 2026-12-08).
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a battery's amp-hours give the panels to recharge it", async () => {
  for (const [q, ah] of [["how many solar panels to charge a 100ah battery", 100], ["how many watts of solar to charge a 100 amp hour battery", 100], ["how many solar panels to charge a 200 ah 12 volt battery", 200]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "solar-panels-for-battery", q);
    assert.equal(r.inputs.amp_hours, ah, q);
  }
});
