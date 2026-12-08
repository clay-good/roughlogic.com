// EVERYDAY QUESTIONS, BATCH 71 (2026-12-08): a mortgage payment answers from
// the principal, rate and term, with no escrow figures to hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { computePITI } from "../../calc-realestate.js";

test("door: a mortgage payment answers without a tax or insurance figure", async () => {
  for (const q of ["mortgage payment on 300000 at 7 percent for 30 years", "what is the payment on a 300000 mortgage at 7 percent for 30 years"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "piti", q);
    assert.equal(r.inputs.principal, 300000, q);
    assert.ok(Math.abs(r.result.monthly_principal_and_interest - 1995.9074855) < 1e-6, q);
  }
});

test("piti: a blank tax and insurance print as zero, not as the whole payment", () => {
  const r = computePITI({ principal: 300000, apr_percent: 7, term_years: 30 });
  assert.equal(r.monthly_tax, 0);
  assert.equal(r.monthly_insurance, 0);
  assert.ok(Math.abs(r.piti - r.monthly_principal_and_interest) < 1e-12);
});
