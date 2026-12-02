// ACI 347 formwork-pressure coefficients: value-pin (calc-construction.js).
//
// computeFormworkPressure applies the ACI 347 chemistry coefficient C_c
// (ACI_C_C) and unit-weight coefficient C_w (the _aciCw formula) to the lateral
// form pressure. The mutation screen (docs/table-mutation-screen.md) found both
// held by no test. A wrong coefficient under-states the pressure a wall form must
// resist (a blowout risk), so each is pinned to ACI 347, authored from the
// standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFormworkPressure } from "../../calc-construction.js";

const base = { pour_rate_ft_per_hr: 5, concrete_temp_F: 70, weight_factor: "normal", unit_weight_pcf: 150, wall_height_ft: 12 };
const Cc = (chemistry) => computeFormworkPressure({ ...base, chemistry }).chemistry_coefficient;
const Cw = (unit_weight_pcf) => computeFormworkPressure({ ...base, unit_weight_pcf }).weight_factor;

// ACI 347 chemistry coefficient C_c.
const CHEM = {
  type_i_no_retarder: 1.0,
  type_i_retarder: 1.2,
  blend_no_retarder: 1.2,
  blend_retarder: 1.4,
  high_blend_no_retarder: 1.4,
  high_blend_retarder: 1.5,
};

test("ACI 347: the chemistry coefficient C_c matches the standard for every mix", () => {
  for (const [chemistry, c] of Object.entries(CHEM)) {
    assert.equal(Cc(chemistry), c, `${chemistry} C_c`);
  }
});

test("ACI 347: a retarder and more supplementary cementitious material raise C_c", () => {
  assert.ok(CHEM.type_i_retarder > CHEM.type_i_no_retarder, "retarder raises C_c");
  assert.ok(CHEM.blend_no_retarder > CHEM.type_i_no_retarder, "blend raises C_c");
  assert.ok(CHEM.high_blend_retarder > CHEM.blend_retarder, "more SCM raises C_c");
});

test("ACI 347: the unit-weight coefficient C_w follows 0.5*(1 + w/145), floored at 0.8, 1.0 at 140-150, w/145 above", () => {
  // Normal-weight 140-150 pcf concrete: C_w = 1.0.
  assert.equal(Cw(150), 1.0, "150 pcf -> 1.0");
  assert.equal(Cw(145), 1.0, "140-150 band -> 1.0");
  // Lightweight below 140: C_w = 0.5*(1 + w/145), not below 0.8.
  assert.ok(Math.abs(Cw(115) - 0.5 * (1 + 115 / 145)) < 1e-9, "115 pcf");
  assert.ok(Math.abs(Cw(135) - 0.5 * (1 + 135 / 145)) < 1e-9, "135 pcf");
  // The 0.8 floor bites for very light concrete (80 pcf would give 0.776).
  assert.equal(Cw(80), 0.8, "0.8 floor");
  // Heavyweight above 150: C_w = w/145.
  assert.ok(Math.abs(Cw(160) - 160 / 145) < 1e-9, "160 pcf -> w/145");
  // C_w never drops below 0.8 and rises with density past 150.
  assert.ok(Cw(160) > Cw(150) && Cw(150) >= Cw(135), "C_w rises with density");
});

test("ACI 347: an unknown chemistry and an unknown weight factor are refused", () => {
  assert.ok(computeFormworkPressure({ ...base, chemistry: "unobtainium" }).error);
  assert.ok(computeFormworkPressure({ ...base, weight_factor: "antigravity" }).error);
});
