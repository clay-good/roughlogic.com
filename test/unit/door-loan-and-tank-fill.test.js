// 2026-12-08 door probes: a loan sum written bare, and a flow beside an
// optional resupply rate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("a bare loan sum before 'at' or 'mortgage' is the principal", async () => {
  for (const [q, p, months] of [["loan payment 25000 at 7% for 5 years", 25000, 60],
    ["monthly payment on a 300000 mortgage at 6.5% for 30 years", 300000, 360]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "loan-payment", q);
    assert.equal(r.inputs.principal, p, q);
    assert.equal(r.inputs.term_months, months, q);
  }
});

test("a flow fills the required flow, not the optional resupply", async () => {
  const r = await answerQuery({ query: "how long to fill a 1000 gallon tank at 10 gpm" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "water-supply-duration");
  assert.equal(r.inputs.flow_gpm, 10);
  assert.ok(!("resupply_gpm" in r.inputs) || r.inputs.resupply_gpm == null);
});
