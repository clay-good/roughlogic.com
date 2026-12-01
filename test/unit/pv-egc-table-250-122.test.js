// PV equipment grounding conductor table (NEC 250.122): value hold (calc-solarfield.js).
//
// _PV_EGC_TABLE_CU is a copy of NEC Table 250.122 (copper equipment grounding
// conductor by overcurrent-device rating), used by the PV 690.45 EGC sizer. The
// mutation screen (docs/table-mutation-screen.md) found 10 of its 11 numbers held
// by no test. This is a SEPARATE copy from EGC_TABLE_AWG in calc-electrical (held
// by nec-grounding-tables.test.js), so it can drift on its own; an undersized
// grounding conductor is a shock/fault-clearing defect.
//
// The expected AWG sizes are authored from NEC Table 250.122 (copper column),
// not copied from the code. The table is internal, so each row is driven through
// computeSolarEgc69045 (OCPD path), which returns egc_awg. Free read-only at
// nfpa.org/freeaccess.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSolarEgc69045 } from "../../calc-solarfield.js";

// [OCPD rating ceiling (A), copper EGC size], from NEC Table 250.122.
const NEC_250_122_CU = [
  [15, "14"], [20, "12"], [60, "10"], [100, "8"], [200, "6"], [300, "4"],
  [400, "3"], [500, "2"], [600, "1"], [800, "1/0"], [1000, "2/0"],
];

const egcFor = (ocpd_rating_a) => computeSolarEgc69045({ ocpd_rating_a, pv_isc_a: 0 }).egc_awg;

test("NEC 250.122: PV copper EGC matches the standard at every OCPD row", () => {
  NEC_250_122_CU.forEach(([ocpd, awg], i) => {
    const prevMax = i > 0 ? NEC_250_122_CU[i - 1][0] : 0;
    // At the row ceiling and just above the previous ceiling -> this row.
    assert.equal(egcFor(ocpd), awg, `OCPD = ${ocpd} A`);
    assert.equal(egcFor(prevMax + 1), awg, `OCPD = ${prevMax + 1} A (mid-gap)`);
  });
});

test("NEC 250.122: the PV EGC never gets smaller as the OCPD grows", () => {
  // Larger AWG number = smaller wire; walking up the OCPD ladder the size label
  // must move toward larger conductors (never back to a smaller one).
  const order = ["14", "12", "10", "8", "6", "4", "3", "2", "1", "1/0", "2/0"];
  let prevIdx = -1;
  for (const [ocpd] of NEC_250_122_CU) {
    const idx = order.indexOf(egcFor(ocpd));
    assert.ok(idx > prevIdx, `OCPD ${ocpd} A: EGC did not grow`);
    prevIdx = idx;
  }
});
