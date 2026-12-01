// Standard wire-rope diameters: completeness (calc-rigging.js).
//
// _WIRE_ROPE_STD_DIA is the ladder of standard wire-rope diameters that
// computeWireRopeDiameterForWll rounds a required size up to. A mutation screen
// (docs/table-mutation-screen.md) found most of its values held by no test.
// Rounding to a wrong diameter under-rates the rope for the load.
//
// The diameters are the standard rope sizes in inches (eighths and sixteenths);
// authored here from those fractions, not copied from the code. Each is driven
// by a required WLL whose exact diameter lands mid-gap below it, so the ladder
// rounds up to that size. diameter = sqrt(WLL * design_factor / construction).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWireRopeDiameterForWll } from "../../calc-rigging.js";

// Standard wire-rope diameters (in): 1/4, 5/16, 3/8, 7/16, 1/2, 9/16, 5/8, 3/4,
// 7/8, 1, 1-1/8, 1-1/4, 1-3/8, 1-1/2.
const DIA = [1 / 4, 5 / 16, 3 / 8, 7 / 16, 1 / 2, 9 / 16, 5 / 8, 3 / 4, 7 / 8, 1, 1 + 1 / 8, 1 + 1 / 4, 1 + 3 / 8, 1 + 1 / 2];

const CF = 46, DF = 5;
// Inverse of diameter = sqrt(wll * DF / CF): wll for a target diameter.
const wllFor = (dia) => (dia * dia * CF) / DF;

test("Standard wire-rope diameters: computeWireRopeDiameterForWll rounds up to every size", () => {
  DIA.forEach((dia, i) => {
    const prev = i > 0 ? DIA[i - 1] : 0;
    const midDia = prev + (dia - prev) / 2; // exact diameter mid-gap below this size
    const r = computeWireRopeDiameterForWll({ wll_required_tons: wllFor(midDia), construction_factor: CF, design_factor: DF });
    assert.ok(!r.error, `${dia}" : ${r.error || "ok"}`);
    assert.ok(Math.abs(r.selected_diameter_in - dia) <= 1e-9, `mid-gap below ${dia}" -> ${r.selected_diameter_in}`);
  });
});
