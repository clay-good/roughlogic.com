// NEC Table 310.16 75 C ampacities, service-conductor set (calc-service.js).
//
// _SC_CU_75 and _SC_AL_75 are the NEC Table 310.16 75 C copper and aluminum
// ampacities used by the dwelling service-conductor sizing tool (310.12). A
// mutation screen (docs/table-mutation-screen.md) found most values held by no
// test. An over-stated ampacity picks an undersized service conductor -- an
// overheating hazard.
//
// This test drives every row through computeServiceConductorSizing and compares
// the chosen size and its ampacity to values authored here from NEC Table
// 310.16 (75 C column), not copied from the code. For each row, a required
// ampacity just below its value selects that conductor (A_req = 0.83 x service
// rating, so service_A = (ampacity - 0.5) / 0.83).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeServiceConductorSizing } from "../../calc-service.js";

// NEC Table 310.16, 75 C column -- [size label, ampacity].
const CU_75 = [
  ["#4", 85], ["#3", 100], ["#2", 115], ["#1", 130], ["1/0", 150], ["2/0", 175],
  ["3/0", 200], ["4/0", 230], ["250 kcmil", 255], ["300 kcmil", 285], ["350 kcmil", 310], ["400 kcmil", 335],
];
const AL_75 = [
  ["#2", 90], ["#1", 100], ["1/0", 120], ["2/0", 135], ["3/0", 155], ["4/0", 180],
  ["250 kcmil", 205], ["300 kcmil", 230], ["350 kcmil", 250], ["400 kcmil", 270],
];

function checkSet(material, rows) {
  for (const [label, amp] of rows) {
    const service_A = (amp - 0.5) / 0.83; // A_req = amp - 0.5 -> selects this row
    const r = computeServiceConductorSizing({ service_A, material });
    assert.ok(!r.error, `${material} ${label}: ${r.error || "ok"}`);
    assert.equal(r.size, label, `${material} ${label} size`);
    assert.equal(r.size_ampacity_A, amp, `${material} ${label} ampacity`);
  }
}

test("NEC 310.16 (75 C Cu): computeServiceConductorSizing pins every copper ampacity", () => {
  checkSet("copper", CU_75);
});

test("NEC 310.16 (75 C Al): computeServiceConductorSizing pins every aluminum ampacity", () => {
  checkSet("aluminum", AL_75);
});
