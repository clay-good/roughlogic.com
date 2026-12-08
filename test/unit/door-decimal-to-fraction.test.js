// "WHAT IS 0.375 AS A FRACTION" IS ANSWERED (2026-12-08).
//
// Decimal to Fraction's schema had lost its value box: the renderer passed
// the value through a local variable, which the schema extractor cannot see,
// so describe and the door offered only the "Round to" dropdown and every
// question came back NO_VALUES or went elsewhere. The renderer now passes the
// box directly. And a bare number on a calculator the question NAMES (its
// name or a curated phrase) fills that calculator's one number box.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery, describe } from "../../mcp/catalog.mjs";

test("decimal-to-fraction describes its value box", async () => {
  const d = await describe({ id: "decimal-to-fraction" });
  assert.ok(d.inputs.some((f) => (f.key || f.name) === "value_in"), JSON.stringify(d.inputs));
});

test("door: decimal-to-fraction questions answer", async () => {
  for (const [q, v, frac] of [["what is 0.375 as a fraction", 0.375, "3/8"], ["decimal to fraction 0.6875", 0.6875, "11/16"],
    ["convert 2.375 inches to a fraction", 2.375, "2-3/8"]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "decimal-to-fraction", q);
    assert.equal(Number(r.inputs.value_in), v, q);
    assert.ok(String(r.result.fraction_text).includes(frac), q + " " + r.result.fraction_text);
  }
});

test("door: a bare number does not choose a calculator by itself", async () => {
  const r = await answerQuery({ query: "0.375" });
  assert.notEqual(r.status, "OK");
});
