// NEC motor full-load-current table: full-cell completeness.
//
// MOTOR_FLA_TABLE in calc-electrical.js carries the standardized AC motor
// full-load currents used to size branch conductors and overcurrent devices.
// A mutation screen (docs/table-mutation-screen.md) found 20 of its 27 values
// held by no test. A wrong FLC undersizes a motor branch circuit, so an error
// here is a safety defect.
//
// This test drives every (hp, voltage, phase) cell through computeMotorFLA and
// compares to currents authored here from NEC Table 430.248 (single-phase) and
// Table 430.250 (three-phase), 2023 edition -- not copied from the code (a test
// that echoed the code would verify nothing). The AHJ-adopted edition governs.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorFLA } from "../../calc-electrical.js";

// NEC Table 430.248 (single-phase) and 430.250 (three-phase), authored from the
// standard. Only the cells the bundled table actually carries are listed.
const SINGLE_PHASE = [
  // hp, 115 V, 230 V
  [0.5, 9.8, 4.9],
  [1, 16, 8],
  [2, null, 12],
  [5, null, 28],
];
const THREE_PHASE = [
  // hp, 208 V, 230 V, 460 V
  [0.5, 2.4, 2.2, 1.1],
  [1, 4.6, 4.2, 2.1],
  [2, 7.5, 6.8, 3.4],
  [5, 16.7, 15.2, 7.6],
  [10, 30.8, 28, 14],
  [25, 74.8, 68, 34],
  [50, 143, 130, 65],
];

test("NEC 430.248: computeMotorFLA pins every single-phase cell", () => {
  for (const [hp, v115, v230] of SINGLE_PHASE) {
    if (v115 !== null) assert.equal(computeMotorFLA({ hp, voltage: 115, phase: "single" }).fla_A, v115, `${hp} HP 115 V`);
    if (v230 !== null) assert.equal(computeMotorFLA({ hp, voltage: 230, phase: "single" }).fla_A, v230, `${hp} HP 230 V`);
  }
});

test("NEC 430.250: computeMotorFLA pins every three-phase cell", () => {
  for (const [hp, v208, v230, v460] of THREE_PHASE) {
    assert.equal(computeMotorFLA({ hp, voltage: 208, phase: "three" }).fla_A, v208, `${hp} HP 208 V`);
    assert.equal(computeMotorFLA({ hp, voltage: 230, phase: "three" }).fla_A, v230, `${hp} HP 230 V`);
    assert.equal(computeMotorFLA({ hp, voltage: 460, phase: "three" }).fla_A, v460, `${hp} HP 460 V`);
  }
});
