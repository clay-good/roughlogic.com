// NEC Table 430.7(B) locked-rotor code letters: value hold (calc-motor.js).
//
// _NEC_430_7B_KVA_PER_HP maps a motor locked-rotor indicating code letter to its
// locked-rotor kVA per horsepower (the upper end of each band), used to size the
// starting current, the instantaneous-trip breaker, and the voltage-dip check.
// The mutation screen (docs/table-mutation-screen.md) found 17 of its 19 numbers
// held by no test. A wrong value mis-states the inrush -- an instantaneous-trip
// and SCCR concern.
//
// The expected kVA/hp are authored from NEC 2023 Table 430.7(B) (each band's
// upper bound; V is "22.4 and up"), not copied from the code. The table is
// internal, so each letter is driven through computeMotorLockedRotorKva, which
// returns kva_per_hp. The letters I, O, and Q are deliberately absent. Free
// read-only at nfpa.org/freeaccess.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorLockedRotorKva } from "../../calc-motor.js";

// NEC Table 430.7(B), kVA/hp at the upper end of each code-letter band.
const NEC_430_7B = {
  A: 3.14, B: 3.54, C: 3.99, D: 4.49, E: 4.99, F: 5.59, G: 6.29, H: 7.09, J: 7.99,
  K: 8.99, L: 9.99, M: 11.19, N: 12.49, P: 13.99, R: 15.99, S: 17.99, T: 19.99,
  U: 22.39, V: 22.4,
};

const kvaPerHp = (code_letter) =>
  computeMotorLockedRotorKva({ horsepower: 10, code_letter, voltage_v: 460, phase: 3 }).kva_per_hp;

test("NEC 430.7(B): every code letter maps to the standard kVA/hp", () => {
  for (const [letter, kva] of Object.entries(NEC_430_7B)) {
    assert.equal(kvaPerHp(letter), kva, `code letter ${letter}`);
  }
});

test("NEC 430.7(B): kVA/hp increases from code letter A to V", () => {
  const letters = Object.keys(NEC_430_7B);
  let prev = 0;
  for (const letter of letters) {
    const kva = kvaPerHp(letter);
    assert.ok(kva > prev, `code letter ${letter}: ${kva} did not rise above the previous band (${prev})`);
    prev = kva;
  }
});

test("NEC 430.7(B): the unused letters I, O, Q are not valid code letters", () => {
  for (const letter of ["I", "O", "Q"]) {
    const r = computeMotorLockedRotorKva({ horsepower: 10, code_letter: letter, voltage_v: 460, phase: 3 });
    assert.ok(r.error, `${letter} should be rejected`);
  }
});
