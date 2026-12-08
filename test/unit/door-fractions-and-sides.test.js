// 2026-12-08 door probes: a written fraction, a list of sides, and a bare
// number followed by the next field's name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { queryFill } from "../../query-fill.js";

test("a written fraction is the one number for decimal-to-fraction", async () => {
  for (const [q, v] of [["what is 3/8 as a decimal", 0.375], ["convert 5/16 to decimal", 0.3125]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.id, "decimal-to-fraction", q);
    assert.equal(r.result.decimal_value_in, v, q);
  }
});

test("a list of sides fills Side a, Side b and Side c in order", async () => {
  for (const q of ["triangle with sides 3 4 and 5", "triangle sides 3 ft, 4 ft and 5 ft"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.deepEqual([r.inputs.side_a, r.inputs.side_b, r.inputs.side_c], [3, 4, 5], q);
    assert.equal(r.result.area, 6, q);
  }
});

test("a bare number does not swallow the next field's name", () => {
  const rows = [{ d: "base_ft", l: "Base", k: "number", u: "ft" }, { d: "height_ft", l: "Height", k: "number", u: "ft" }];
  assert.deepEqual(queryFill("base 10 height 6", rows, {}).filled, { base_ft: "10", height_ft: "6" });
});
