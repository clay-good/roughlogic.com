// PDI WH-201 water-hammer arrestor sizing: value-pin (calc-plumbing.js).
//
// PDI_WH_ARRESTOR_SIZES maps a water-supply fixture-unit (WSFU) total to a PDI
// WH-201 arrestor designation (AA-A through AA-F). The mutation screen (docs/
// table-mutation-screen.md) found half its numbers held by no test. Too small an
// arrestor cannot absorb the branch's water-hammer surge, so the fixture-unit
// ceilings are value-pinned to the published PDI WH-201 ranges.
//
// computeWaterHammerArrestor selects the smallest designation whose WSFU ceiling
// covers the load. The test authors the PDI ranges here (not from the code) and
// drives each ceiling and the unit just above it, pinning both the designations
// and their WSFU thresholds, plus the ascending ladder and the over-range refusal.

import { test } from "node:test";
import assert from "node:assert/strict";

import { PDI_WH_ARRESTOR_SIZES, computeWaterHammerArrestor } from "../../calc-plumbing.js";

// PDI WH-201 unit sizing: designation -> maximum WSFU it covers.
const PDI = [
  { designation: "AA-A", max_wsfu: 11 },
  { designation: "AA-B", max_wsfu: 32 },
  { designation: "AA-C", max_wsfu: 60 },
  { designation: "AA-D", max_wsfu: 113 },
  { designation: "AA-E", max_wsfu: 154 },
  { designation: "AA-F", max_wsfu: 330 },
];

test("PDI WH-201: the exported size table matches the published designations and WSFU ceilings", () => {
  assert.deepEqual(PDI_WH_ARRESTOR_SIZES, PDI);
});

test("PDI WH-201: a load at a designation's ceiling picks it; one unit more picks the next", () => {
  PDI.forEach(({ designation, max_wsfu }, i) => {
    assert.equal(computeWaterHammerArrestor({ wsfu: max_wsfu }).designation, designation, `WSFU ${max_wsfu} -> ${designation}`);
    if (i + 1 < PDI.length) {
      assert.equal(computeWaterHammerArrestor({ wsfu: max_wsfu + 1 }).designation, PDI[i + 1].designation, `WSFU ${max_wsfu + 1} -> ${PDI[i + 1].designation}`);
    }
  });
});

test("PDI WH-201: the smallest arrestor (AA-A) covers a one-fixture-unit branch", () => {
  assert.equal(computeWaterHammerArrestor({ wsfu: 1 }).designation, "AA-A");
});

test("PDI WH-201: the WSFU ceilings ascend across the ladder", () => {
  for (let i = 1; i < PDI_WH_ARRESTOR_SIZES.length; i++) {
    assert.ok(PDI_WH_ARRESTOR_SIZES[i].max_wsfu > PDI_WH_ARRESTOR_SIZES[i - 1].max_wsfu, `${PDI_WH_ARRESTOR_SIZES[i].designation} ceiling not above the previous`);
  }
});

test("PDI WH-201: a load past the largest designation and a non-positive load are refused", () => {
  assert.ok(computeWaterHammerArrestor({ wsfu: 331 }).error, "over 330 WSFU exceeds the table");
  assert.ok(computeWaterHammerArrestor({ wsfu: 0 }).error, "a non-positive WSFU is refused");
});
