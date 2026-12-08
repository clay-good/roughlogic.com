// A DOLLAR SUM IN A QUESTION REACHES ITS FIELD (added 2026-12-08).
//
// query-fill turns "$250,000" into "250000 usd", but a field takes it by unit
// only when its label declares usd: "Principal" and "Principal (loan amount, $)"
// declared none, so "monthly payment on a $250,000 loan" left the principal
// missing. The labels now end in "($)".
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { unitFromLabel } from "../../field-units.js";

test("query: a $ loan amount fills the loan-payment principal", async () => {
  const r = await answerQuery({ query: "monthly payment on a $250,000 loan at 6.5% for 30 years" });
  assert.equal(r.id, "loan-payment");
  assert.equal(Number(r.inputs.principal), 250000);
  assert.notEqual(r.status, "MISSING_INPUTS");
});

test("labels: every relabeled money sum declares usd", () => {
  for (const l of ["Principal ($)", "Loan amount, principal ($)", "Incremental cost ($)", "Cost per cylinder ($, optional)", "Financing, points + interest ($)"]) {
    assert.equal(unitFromLabel(l), "usd", l);
  }
});
