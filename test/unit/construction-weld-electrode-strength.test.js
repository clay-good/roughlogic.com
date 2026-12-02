// Weld electrode tensile strengths, construction copy: value hold (calc-construction.js).
//
// _V27_FEXX (calc-construction.js) is a second copy of the AWS electrode tensile
// strength table (the first is _FEXX in calc-metalair, held separately), used by
// the fillet-weld strength tile. The mutation screen (docs/table-mutation-screen.md)
// found 2 of its 3 numbers held by no test. Since it is an independent copy, it
// can drift on its own; an over-stated F_EXX over-rates the weld.
//
// The classification is self-defining -- the XX in an AWS A5.1 electrode number
// IS its minimum tensile strength in ksi (E70 -> 70) -- so the expected value is
// parsed from the classification, not copied from the code. Driven through
// computeFilletWeldStrength (returns F_Exx_ksi).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFilletWeldStrength } from "../../calc-construction.js";

const ELECTRODES = ["E60", "E70", "E80"];

const fexx = (electrode) =>
  computeFilletWeldStrength({ mode: "capacity-from-size", leg_in: 0.25, length_in: 10, electrode, method: "ASD" }).F_Exx_ksi;

test("AWS (construction copy): each electrode's F_EXX equals the ksi in its classification", () => {
  for (const e of ELECTRODES) {
    assert.equal(fexx(e), Number(e.slice(1)), e);
  }
});

test("AWS (construction copy): strength rises with the classification, and an off-table electrode is rejected", () => {
  assert.ok(fexx("E60") < fexx("E70") && fexx("E70") < fexx("E80"), "F_EXX rises E60 -> E70 -> E80");
  const r = computeFilletWeldStrength({ mode: "capacity-from-size", leg_in: 0.25, length_in: 10, electrode: "E90", method: "ASD" });
  assert.ok(r.error && /Electrode must be one of/.test(r.error), r.error || "expected an unknown-electrode error");
});
