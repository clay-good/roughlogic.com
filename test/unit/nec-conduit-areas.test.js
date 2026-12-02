// NEC Chapter 9 Table 4 conduit areas: completeness (calc-electrical.js).
//
// CONDUIT_AREAS_IN2 is the total internal cross-sectional area used by the
// conduit-fill check. A mutation screen (docs/table-mutation-screen.md) found
// 16 of its 18 values held by no test. An over-stated area passes an overfilled
// conduit -- conductors derate on heat, so this is a safety value.
//
// This test drives every (conduit, trade size) cell through computeConduitFill
// and compares the returned conduit_area_in2 to areas authored here from NEC
// Chapter 9, Table 4 (total 100% area), not copied from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConduitFill } from "../../calc-electrical.js";

// NEC Chapter 9, Table 4 -- total area (100%), in^2.
const TABLE4 = {
  EMT: { "1/2": 0.304, "3/4": 0.533, "1": 0.864, "1-1/4": 1.496, "1-1/2": 2.036, "2": 3.356 },
  PVC_40: { "1/2": 0.285, "3/4": 0.508, "1": 0.832, "1-1/4": 1.453, "1-1/2": 1.986, "2": 3.291 },
  RMC: { "1/2": 0.314, "3/4": 0.549, "1": 0.887, "1-1/4": 1.526, "1-1/2": 2.071, "2": 3.408 },
};

const ONE_CONDUCTOR = [{ awg: "12", insulation: "THHN", count: 1 }];

test("NEC Ch. 9 Table 4: computeConduitFill pins every conduit area", () => {
  for (const [conduit, sizes] of Object.entries(TABLE4)) {
    for (const [trade_size, area] of Object.entries(sizes)) {
      const r = computeConduitFill({ conduit, trade_size, conductors: ONE_CONDUCTOR });
      assert.ok(!r.error, `${conduit} ${trade_size}: ${r.error || "ok"}`);
      assert.equal(r.conduit_area_in2, area, `${conduit} ${trade_size}"`);
    }
  }
});

// NEC Chapter 9, Table 1: the allowable fill fraction is 53% for one conductor,
// 31% for two, and 40% for three or more. The module test pins the 1- and
// 2-conductor cases; this pins the 3-or-more case, which governs most runs.
const thr = (count) => computeConduitFill({ conduit: "EMT", trade_size: "1", conductors: [{ insulation: "THHN", awg: "12", count }] }).threshold_percent;
test("NEC Ch. 9 Table 1: three or more conductors use the 40% fill threshold", () => {
  assert.equal(thr(3), 40);
  assert.equal(thr(10), 40);
});

// NEC Chapter 9, Note 7: with three or more conductors all of the same size, a
// calculated maximum whose decimal fraction is 0.8 or larger rounds UP. The
// Annex C tables are built on this -- six 8 AWG THHN are permitted in 3/4 in EMT
// even though they fill 41.2% (over the 40% line), because the exact count is
// 5.82. The rule is authored from the NEC, not the code; a regression that
// dropped it would reject a conduit the NEC permits, or (if inverted) pass one
// it forbids.
test("NEC Ch. 9 Note 7: the 0.8 round-up permits six 8 AWG THHN in 3/4 in EMT", () => {
  const six = computeConduitFill({ conduit: "EMT", trade_size: "3/4", conductors: [{ insulation: "THHN", awg: "8", count: 6 }] });
  assert.ok(six.fill_percent > 40, "six fill is actually over the 40% line");
  assert.equal(six.pass, true, "but Note 7 (5.82 -> 6) permits them");
  // Seven is 6.79 -> rounds down to six, so seven do not fit.
  assert.equal(computeConduitFill({ conduit: "EMT", trade_size: "3/4", conductors: [{ insulation: "THHN", awg: "8", count: 7 }] }).pass, false, "seven exceed the round-up");
});
