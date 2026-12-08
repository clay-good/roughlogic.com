// "6.5 percent" RANKS LIKE "6.5%" (added 2026-12-08).
//
// The tokenizer drops "%", so "6.5%" adds nothing to the ranking, but "6.5
// percent" added the topic word "percent" -- and "monthly payment on a 250000
// loan at 6.5 percent for 30 years" went to debt-to-income instead of the loan
// payment the "%" form reached. A "percent" (or "pct") right after a number is
// that number's unit, not a topic word; "percent grade" with no number still is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeQuery } from "../../search-discovery.js";
import { answerQuery } from "../../mcp/catalog.mjs";

test("normalizeQuery: a number's percent unit is not a token; a bare 'percent' still is", () => {
  assert.deepEqual(normalizeQuery("loan at 6.5 percent").tokens, normalizeQuery("loan at 6.5%").tokens);
  assert.deepEqual(normalizeQuery("loan at 6.5 pct").tokens, normalizeQuery("loan at 6.5%").tokens);
  assert.ok(normalizeQuery("percent grade of a road").tokens.includes("percent"));
});

test("door: the percent-word loan question answers as the loan payment", async () => {
  const a = await answerQuery({ query: "monthly payment on a 250000 loan at 6.5 percent for 30 years" });
  const b = await answerQuery({ query: "monthly payment on a 250000 loan at 6.5% for 30 years" });
  assert.equal(a.id, "loan-payment");
  assert.equal(a.id, b.id);
});

test("door: a bare loan amount next to the word loan fills the principal", async () => {
  for (const q of ["monthly payment on a 250000 loan at 6.5 percent for 30 years", "payment on a 250,000 loan at 7% for 15 years"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "loan-payment", q);
    assert.equal(Number(r.inputs.principal), 250000, q);
  }
});
