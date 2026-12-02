// Weld electrode tensile strengths (AWS classification): value hold (calc-metalair.js).
//
// _FEXX maps an AWS filler-metal classification (EXX) to its minimum tensile
// strength F_EXX (ksi), which sets the design strength of a groove weld. The
// mutation screen (docs/table-mutation-screen.md) found 5 of its 6 numbers held
// by no test. An over-stated F_EXX over-rates the weld.
//
// The classification is self-defining: the "XX" in an AWS A5.1 electrode number
// IS the minimum tensile strength in ksi (E70 -> 70 ksi), so the expected value
// is parsed from the classification, not copied from the code. The table is
// internal, so each is driven through computeGrooveWeldStrength (returns
// F_Exx_ksi).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGrooveWeldStrength } from "../../calc-metalair.js";

const ELECTRODES = ["E60", "E70", "E80", "E90", "E100", "E110"];

const fexx = (electrode) =>
  computeGrooveWeldStrength({
    weld_type: "PJP", effective_throat_in: 0.25, base_thickness_in: 0.5,
    length_in: 10, applied_load_lb: 1000, electrode,
  }).F_Exx_ksi;

test("AWS: each electrode's F_EXX equals the ksi in its classification", () => {
  for (const e of ELECTRODES) {
    assert.equal(fexx(e), Number(e.slice(1)), e);
  }
});

test("AWS: electrode strength increases with the classification number", () => {
  let prev = 0;
  for (const e of ELECTRODES) {
    const f = fexx(e);
    assert.ok(f > prev, `${e}: ${f} not greater than the lower classification (${prev})`);
    prev = f;
  }
});

test("AWS: an electrode outside the table is rejected, not run as E70", () => {
  const r = computeGrooveWeldStrength({
    weld_type: "PJP", effective_throat_in: 0.25, base_thickness_in: 0.5,
    length_in: 10, applied_load_lb: 1000, electrode: "E75",
  });
  assert.ok(r.error && /electrode classification/.test(r.error), r.error || "expected an unknown-electrode error");
});
