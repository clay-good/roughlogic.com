// NEC Chapter 9 Table 5 conductor areas: completeness (calc-electrical.js).
//
// CONDUCTOR_AREAS_IN2 (with _THHN_AREAS_IN2 shared by THHN and THWN) is the
// approximate conductor area used by the conduit-fill check. A mutation screen
// (docs/table-mutation-screen.md) found most values held by no test. An
// understated conductor area passes an overfilled conduit -- a heat/derating
// hazard.
//
// This test drives every (insulation, AWG) cell through computeConduitFill with
// a single conductor so fill_in2 equals that conductor's area, and compares to
// areas authored here from NEC Chapter 9, Table 5, not copied from the code.
// THHN and THWN share one table object, so holding THHN holds THWN too.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConduitFill } from "../../calc-electrical.js";

// NEC Chapter 9, Table 5 -- approximate area, in^2.
const TABLE5 = {
  THHN: { "14": 0.0097, "12": 0.0133, "10": 0.0211, "8": 0.0366, "6": 0.0507, "4": 0.0824, "2": 0.1158, "1": 0.1562, "1/0": 0.1855, "2/0": 0.2223, "3/0": 0.2679, "4/0": 0.3237 },
  XHHW: { "14": 0.0139, "12": 0.0181, "10": 0.0243, "8": 0.0437, "6": 0.0590 },
};

const areaOf = (insulation, awg) =>
  computeConduitFill({ conduit: "RMC", trade_size: "2", conductors: [{ awg, insulation, count: 1 }] });

test("NEC Ch. 9 Table 5: computeConduitFill pins every conductor area", () => {
  for (const [insulation, sizes] of Object.entries(TABLE5)) {
    for (const [awg, area] of Object.entries(sizes)) {
      const r = areaOf(insulation, awg);
      assert.ok(!r.error, `${insulation} ${awg}: ${r.error || "ok"}`);
      assert.equal(r.fill_in2, area, `${insulation} ${awg} AWG`);
    }
  }
  // THWN shares the THHN area object; a representative cell confirms it resolves.
  assert.equal(areaOf("THWN", "12").fill_in2, TABLE5.THHN["12"], "THWN 12 AWG == THHN");
});
