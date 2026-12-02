// Color-correction gel mired shifts: value + sign/ordering hold (calc-stageproduction.js).
//
// MIRED_CORRECTIONS holds the mired shift of each standard CTB/CTO color-
// correction gel, used to pick the gel that moves a source color temperature to
// a target. The mutation screen (docs/table-mutation-screen.md) found 8 of its 9
// numbers held by no test. A wrong shift picks the wrong gel.
//
// The expected shifts are authored from the Lee filter mired values (Full CTO
// +167, Full CTB -131, etc.), not copied from the code. CTB gels raise the color
// temperature (negative mired shift) and CTO gels lower it (positive), and the
// magnitude grows with the gel strength. The table is exported.

import { test } from "node:test";
import assert from "node:assert/strict";

import { MIRED_CORRECTIONS } from "../../calc-stageproduction.js";

// Lee standard mired shifts.
const LEE = [
  { name: "Full CTB", shift: -131 },
  { name: "Half CTB", shift: -68 },
  { name: "Quarter CTB", shift: -30 },
  { name: "Eighth CTB", shift: -12 },
  { name: "Eighth CTO", shift: 20 },
  { name: "Quarter CTO", shift: 42 },
  { name: "Half CTO", shift: 81 },
  { name: "3/4 CTO", shift: 131 },
  { name: "Full CTO", shift: 167 },
];

test("mired gel shifts match the Lee standard values", () => {
  assert.deepEqual(MIRED_CORRECTIONS, LEE);
});

test("CTB gels cool (negative shift), CTO gels warm (positive shift)", () => {
  for (const g of MIRED_CORRECTIONS) {
    if (/CTB/.test(g.name)) assert.ok(g.shift < 0, `${g.name}: CTB should be a negative mired shift`);
    if (/CTO/.test(g.name)) assert.ok(g.shift > 0, `${g.name}: CTO should be a positive mired shift`);
  }
});

test("mired shift increases monotonically from Full CTB to Full CTO", () => {
  let prev = -Infinity;
  for (const g of MIRED_CORRECTIONS) {
    assert.ok(g.shift > prev, `${g.name}: shift ${g.shift} not greater than the previous (${prev})`);
    prev = g.shift;
  }
});
