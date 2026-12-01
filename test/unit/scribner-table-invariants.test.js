// Scribner Decimal C log rule: structural invariants (calc-agriculture.js).
//
// SCRIBNER_DECIMAL_C gives board-foot log volume keyed by diameter inside bark
// (DIB), as an array of volumes by log length. The mutation screen
// (docs/table-mutation-screen.md) flagged most of its 150 values as held by no
// test. The exact board-foot figures come from the published Scribner Decimal C
// rule (not reproduced here), but the table has a required shape: a longer log
// of the same diameter, or a larger-diameter log of the same length, never
// scales out to fewer board feet. Pinning that two-way monotonicity catches a
// transcription error without reproducing the full log rule.

import { test } from "node:test";
import assert from "node:assert/strict";

import { SCRIBNER_DECIMAL_C } from "../../calc-agriculture.js";

test("SCRIBNER_DECIMAL_C: volume rises with both log length and diameter", () => {
  const dibs = Object.keys(SCRIBNER_DECIMAL_C).map(Number).sort((a, b) => a - b);
  assert.ok(dibs.length >= 2, "needs >= 2 diameters");
  const cols = SCRIBNER_DECIMAL_C[dibs[0]].length;
  assert.ok(cols >= 2, "needs >= 2 length columns");

  for (const d of dibs) {
    const row = SCRIBNER_DECIMAL_C[d];
    assert.equal(row.length, cols, `DIB ${d}: inconsistent column count`);
    for (let i = 0; i < row.length; i++) {
      assert.ok(row[i] > 0, `DIB ${d} col ${i}: volume ${row[i]} not positive`);
      // (1) Non-decreasing with log length (along the row).
      if (i > 0) assert.ok(row[i] >= row[i - 1], `DIB ${d}: volume falls from length col ${i - 1} (${row[i - 1]}) to ${i} (${row[i]})`);
    }
  }
  // (2) Non-decreasing with diameter (down each length column).
  for (let c = 0; c < cols; c++) {
    for (let i = 1; i < dibs.length; i++) {
      const prev = SCRIBNER_DECIMAL_C[dibs[i - 1]][c], cur = SCRIBNER_DECIMAL_C[dibs[i]][c];
      assert.ok(cur >= prev, `length col ${c}: volume falls from DIB ${dibs[i - 1]} (${prev}) to ${dibs[i]} (${cur})`);
    }
  }
});
