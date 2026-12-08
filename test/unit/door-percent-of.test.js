// "WHAT IS 15 PERCENT OF 240" ANSWERS (spec-v2050, 2026-12-08): a question
// that is only a percent of a number goes straight to Percent of a Number.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a percent of a number, and a percent off it", async () => {
  for (const [q, part] of [["what is 15 percent of 240", 36], ["20% of $85", 17], ["what's 8.25% of 1,250", 103.125]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "percent-of", q);
    assert.ok(Math.abs(r.result.part - part) < 1e-9, q);
  }
  const off = await answerQuery({ query: "how much is 30 percent off 80" });
  assert.equal(off.id, "percent-of");
  assert.equal(off.result.decreased, 56);
});
