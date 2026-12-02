// Softwood lumber nominal-to-actual dressed sizes: value-pin + section link
// (calc-construction.js).
//
// LUMBER_NOMINAL_TO_ACTUAL gives the actual (dressed, surfaced dry) breadth and
// depth of each nominal dimension-lumber size, per the US DOC Voluntary Product
// Standard PS 20 (American Softwood Lumber Standard): a nominal 2-in member is
// 1.5 in thick, and the face width loses 1/2 in below 8 in nominal and 3/4 in at
// 8 in and above. The mutation screen (docs/table-mutation-screen.md) found these
// held by no test; a wrong dressed size mis-sizes every span and section that
// reads it. Values are authored from PS 20, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { LUMBER_NOMINAL_TO_ACTUAL, computeLumberSpan } from "../../calc-construction.js";

// PS 20 dressed dry dimensions (in): nominal-2 thickness 1.5; width minus 0.5
// below 8 in, minus 0.75 at 8 in and above.
const PS20 = {
  "2x4": { b_in: 1.5, d_in: 3.5 },
  "2x6": { b_in: 1.5, d_in: 5.5 },
  "2x8": { b_in: 1.5, d_in: 7.25 },
  "2x10": { b_in: 1.5, d_in: 9.25 },
  "2x12": { b_in: 1.5, d_in: 11.25 },
};

test("PS 20: every nominal size dresses to the published actual dimensions", () => {
  for (const [size, { b_in, d_in }] of Object.entries(PS20)) {
    assert.ok(LUMBER_NOMINAL_TO_ACTUAL[size], `${size} present`);
    assert.equal(LUMBER_NOMINAL_TO_ACTUAL[size].b_in, b_in, `${size} thickness`);
    assert.equal(LUMBER_NOMINAL_TO_ACTUAL[size].d_in, d_in, `${size} depth`);
  }
});

test("PS 20: the dressing rule holds -- 1.5 in thick, width less 0.5 under 8 in and 0.75 at/above", () => {
  for (const [size, { b_in, d_in }] of Object.entries(PS20)) {
    const nominalWidth = Number(size.split("x")[1]);
    assert.equal(b_in, 1.5, `${size}: nominal-2 dresses to 1.5 in`);
    const expected = nominalWidth < 8 ? nominalWidth - 0.5 : nominalWidth - 0.75;
    assert.equal(d_in, expected, `${size}: width dresses by the PS 20 rule`);
  }
});

test("PS 20: computeLumberSpan reads the actual depth from the table (section c = d/2)", () => {
  for (const [size, { d_in }] of Object.entries(PS20)) {
    const r = computeLumberSpan({ species_grade: "SYP_No2", nominal_size: size, total_load_psf: 40 });
    assert.ok(!r.error, `${size}: ${r.error || "ok"}`);
    assert.equal(r.section.c_in, d_in / 2, `${size}: section neutral axis is the table depth / 2`);
  }
});
