// NEC Table 310.16 copper 75 C ampacities: the governing values (calc-solar.js).
//
// _NEC_310_16_CU_75C caps the EV-charger conductor pick in computeEvChargerLoad
// (Math.min against a first-principles physics model). A mutation screen
// (docs/table-mutation-screen.md) found all 13 of its values held by no test.
// An over-stated ampacity picks an undersized conductor -- an overheating
// hazard.
//
// The physics model governs below 6 AWG, so only the nine values from 6 AWG up
// (65-230 A) are the ones the min actually returns; those are held here. The
// four smaller values (14/12/10/8 AWG: 20/25/35/50 A) are masked by the physics
// model and need a dedicated ampacity consumer to hold cleanly.
//
// Ampacities authored here from NEC Table 310.16 (75 C copper), not copied from
// the code. For each size, a continuous load just below the ampacity selects
// that size; just above it steps to the next. continuous = charger_amps * 1.25.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEvChargerLoad } from "../../calc-solar.js";

// [AWG, ampacity, next larger AWG] -- NEC Table 310.16, 75 C copper.
const GOVERNING = [
  ["6", 65, "4"], ["4", 85, "3"], ["3", 100, "2"], ["2", 115, "1"],
  ["1", 130, "1/0"], ["1/0", 150, "2/0"], ["2/0", 175, "3/0"],
  ["3/0", 200, "4/0"], ["4/0", 230, null],
];

const pick = (continuousA) =>
  computeEvChargerLoad({ charger_amps: continuousA / 1.25, main_breaker_a: 400 }).recommended_conductor_awg;

test("NEC 310.16 (75 C Cu): computeEvChargerLoad pins the governing ampacities", () => {
  for (const [awg, amp, nextAwg] of GOVERNING) {
    assert.equal(pick(amp - 0.5), awg, `${amp} A -> ${awg} AWG`);
    // Just above the ampacity must step to the next size (none past 4/0).
    assert.equal(pick(amp + 0.5), nextAwg, `just above ${amp} A -> ${nextAwg}`);
  }
});
