// EVERYDAY QUESTIONS, BATCH 47 (2026-12-08): a credit-card payoff written with
// bare numbers, joists for a deck given as two sides, and a tip on a bill.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: how long to pay off a balance, with or without dollar signs", async () => {
  for (const q of [
    "how long to pay off 5000 credit card at 20 percent paying 200 a month",
    "how long to pay off $5,000 at 20% apr paying $200 a month",
    "how long to pay off a 5000 balance at 20 percent with 200 monthly payments",
  ]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "debt-payoff-time", q);
    assert.deepEqual([r.inputs.balance, r.inputs.apr_pct, r.inputs.monthly_payment].map(Number), [5000, 20, 200], q);
  }
});

test("door: joists for a deck read its two sides and a bare on-center spacing", async () => {
  const r = await answerQuery({ query: "how many joists for a 12 by 20 deck 16 inches on center" });
  assert.equal(r.id, "joist-count");
  // Spaced along the long side, spanning the short one: 20 ft / 16 in = 15 spaces + 1.
  assert.deepEqual([r.inputs.run_ft, r.inputs.span_ft, r.inputs.spacing_in].map(Number), [20, 12, 16]);
  assert.equal(r.result.joists, 16);
  const oc = await answerQuery({ query: "how many joists for a 20 ft run 12 ft span 16 on center" });
  assert.equal(Number(oc.inputs.spacing_in), 16);
  assert.ok(!oc.inputs.extra_joists);
});

test("door: a tip on a bill is a percent of it", async () => {
  for (const [q, tip, total] of [["tip on 85 dollars at 18 percent", 15.3, 100.3], ["what is a 20 percent tip on a $64.50 bill", 12.9, 77.4]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "percent-of", q);
    assert.ok(Math.abs(r.result.part - tip) < 1e-9, q);
    assert.ok(Math.abs(r.result.increased - total) < 1e-9, q);
  }
  assert.equal((await answerQuery({ query: "crew tip out each person" })).id, "tip-out");
});
