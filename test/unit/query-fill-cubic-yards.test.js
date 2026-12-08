// A CUBIC YARD IS A CUBIC YARD, HOWEVER IT IS SPELLED (2026-12-08).
//
// "how much does 1 cubic yard of concrete weigh" filled nothing. The question's
// "cu yd" reads as yd3 and the label's "(cubic yards)" as cy: one unit at one
// factor, but the fill took it for a conversion, and a conversion is vetoed
// when a word that names no field ("concrete") sits beside the number. Two
// spellings of one unit are now the same unit. And "3 yards of concrete" is
// the trades' cubic yard, not a length.
import { test } from "node:test";
import assert from "node:assert/strict";
import { queryFill } from "../../query-fill.js";
import { unitFromLabel } from "../../field-units.js";

const row = (d, l) => ({ d, l, k: "number", u: unitFromLabel(l) });
const rows = [row("cubic_yards", "Volume (cubic yards)"), row("density_pcf", "Unit weight (lb/ft³: normal 145–150, lightweight 90–120)")];

test("a cubic yard fills a cubic-yards field beside a material word", () => {
  for (const [q, v] of [["how much does 1 cubic yard of concrete weigh", "1"], ["2 cu yd concrete weight", "2"], ["3 cubic yards concrete", "3"]]) {
    const r = queryFill(q, rows);
    assert.equal(r.filled.cubic_yards, v, q);
    assert.ok(!r.converted.includes("cubic_yards"), q);
  }
});

test("'yards of concrete' is cubic yards", () => {
  assert.equal(queryFill("weight of 3 yards of concrete", rows).filled.cubic_yards, "3");
  assert.equal(queryFill("weight of 3 yd gravel", rows).filled.cubic_yards, "3");
});

test("a real conversion still converts, and a yard of fence is still a length", () => {
  const r = queryFill("weight of 54 cubic feet of concrete", rows);
  assert.equal(r.filled.cubic_yards, "2");
  assert.ok(r.converted.includes("cubic_yards"));
  const len = [{ d: "length_ft", l: "Fence length (ft)", k: "number", u: "ft" }];
  assert.equal(queryFill("30 yards of fence", len).filled.length_ft, "90");
});
