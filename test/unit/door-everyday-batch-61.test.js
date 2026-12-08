// EVERYDAY QUESTIONS, BATCH 61 (2026-12-08): the weight of a post or timber
// reaches the lumber-weight calculator, not column buckling. A timber's
// dressed size is left for the reader to enter: timbers are sold both
// surfaced (a 6x6 at 5.5 in) and rough-sawn (a full 6 in).
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a post's weight reaches lumber weight, not column buckling", async () => {
  const four = await answerQuery({ query: "how much does a 4x4 8 ft post weigh" });
  assert.equal(four.id, "lumber-weight");
  assert.deepEqual([Number(four.inputs.thickness_in), Number(four.inputs.width_in), Number(four.inputs.length_ft)], [3.5, 3.5, 8]);
  const six = await answerQuery({ query: "how much does a 6x6 8 ft long post weigh" });
  assert.equal(six.id, "lumber-weight");
  assert.equal(Number(six.inputs.length_ft), 8);
  assert.equal(six.inputs.thickness_in, undefined);
});
