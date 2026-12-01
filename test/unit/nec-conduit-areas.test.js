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
