// AWG circular-mil areas: full-table completeness (calc-mechanic.js).
//
// _AWG_CIRCULAR_MILS backs computeAbycDcWire's voltage-drop wire sizing. A
// mutation screen (docs/table-mutation-screen.md) found all 14 of its circular-
// mil areas held by no test. A wrong area picks the wrong AWG and undersizes a
// DC conductor, so an error here is a safety defect.
//
// This test drives every rung through computeAbycDcWire and compares both the
// chosen AWG and its exact circular-mil area to values authored here from the
// standard AWG/ASTM B258 circular-mil areas (also NEC Chapter 9, Table 8), not
// copied from the code -- a test that echoed the code would verify nothing.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAbycDcWire } from "../../calc-mechanic.js";

// Standard AWG circular-mil areas (ASTM B258 / NEC Ch. 9 Table 8), authored
// here. Only the rungs the bundled table carries are listed (it skips 3 AWG).
const AWG_CM = [
  ["18", 1620], ["16", 2580], ["14", 4110], ["12", 6530], ["10", 10380],
  ["8", 16510], ["6", 26240], ["4", 41740], ["2", 66360], ["1", 83690],
  ["1/0", 105600], ["2/0", 133100], ["3/0", 167800], ["4/0", 211600],
];

// computeAbycDcWire: circular_mils = 10.75 * i * (2 * len) / v_drop_v. With
// len = 10 ft, v = 100 V, drop = 1% -> v_drop_v = 1 V, so circular_mils = 215 * i.
const forArea = (targetCm) => ({ current_a: targetCm / 215, run_length_ft: 10, system_voltage_v: 100, drop_pct: 1 });

test("AWG circular mils: computeAbycDcWire pins every rung's area and AWG", () => {
  AWG_CM.forEach(([awg, cm], i) => {
    const prev = i > 0 ? AWG_CM[i - 1][1] : 0;
    const midBelow = prev + (cm - prev) / 2; // rounds up to this rung
    const r = computeAbycDcWire(forArea(midBelow));
    assert.equal(r.awg, awg, `AWG at mid-gap below ${cm} cmil`);
    assert.equal(r.awg_cm, cm, `exact area for AWG ${awg}`);
    // Just above this rung's area must fall to the next rung -- pins the
    // threshold value itself against an upward mutation.
    if (i + 1 < AWG_CM.length) {
      const [nextAwg, nextCm] = AWG_CM[i + 1];
      const r2 = computeAbycDcWire(forArea(cm + (nextCm - cm) / 2));
      assert.equal(r2.awg, nextAwg, `AWG just above ${cm} cmil -> ${nextAwg}`);
      assert.equal(r2.awg_cm, nextCm, `exact area for next AWG ${nextAwg}`);
    }
  });
});
