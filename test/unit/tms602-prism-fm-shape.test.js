// TMS 602 Table 2 concrete-masonry unit-strength method: shape hold.
//
// _PRISM_FM_TABLE (calc-masonry.js) maps a CMU net-area unit strength and mortar
// type (M or S, vs N) to the specified masonry compressive strength f'm, per the
// TMS 602 unit-strength method. The mutation screen (docs/table-mutation-screen.md)
// found 8 of its 18 numbers held by no test. The exact tabulated values need the
// TMS 602 standard, which is paywalled and refuses scripted fetch, so this test
// pins only the relationships the method requires -- NOT the absolute values,
// which a later pass should verify against the published table:
//   - f'm rises as the unit strength rises (within a mortar type);
//   - f'm never exceeds the unit's own strength (the assembly is weaker);
//   - at the same unit strength, Type M or S mortar yields a higher f'm than the
//     weaker Type N mortar.
// This catches an ordering- or magnitude-breaking transcription error without
// claiming the table's numbers are correct.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMasonryPrismFm } from "../../calc-masonry.js";

// The unit-strength breakpoints the table tabulates, per mortar type.
const UNIT_BREAKPOINTS = {
  ms: [2000, 2600, 3250, 3900, 4500],
  n: [2000, 2650, 3400, 4350],
};

const fmAt = (mortar_type, unit_strength_psi) =>
  computeMasonryPrismFm({ unit_type: "concrete", unit_strength_psi, mortar_type }).f_m_psi;

test("TMS 602: f'm rises with unit strength, and never exceeds the unit strength", () => {
  for (const mortar_type of ["ms", "n"]) {
    let prev = 0;
    for (const u of UNIT_BREAKPOINTS[mortar_type]) {
      const fm = fmAt(mortar_type, u);
      assert.ok(fm > prev, `${mortar_type} u=${u}: f'm ${fm} did not rise above the weaker unit (${prev})`);
      assert.ok(fm <= u, `${mortar_type} u=${u}: f'm ${fm} exceeds the unit strength`);
      prev = fm;
    }
  }
});

test("TMS 602: Type M/S mortar yields a higher f'm than Type N at the same unit strength", () => {
  // Compare over the unit-strength range the N column also tabulates.
  for (const u of [2000, 2650, 3400, 4350]) {
    assert.ok(fmAt("ms", u) > fmAt("n", u), `at u=${u} psi, M/S f'm should exceed N f'm`);
  }
});
