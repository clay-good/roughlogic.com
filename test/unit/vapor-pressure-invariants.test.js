// Water vapor-pressure table: structural invariants + anchor (calc-hvac.js).
//
// VAPOR_PRESSURE_F_PSI is water's saturation pressure by temperature (steam
// tables), used for NPSH. The mutation screen (docs/table-mutation-screen.md)
// found most of its values held by no test. The table is internal, but its
// vapor head is exposed through computeNPSHa (H_vapor_ft). Water's saturation
// pressure strictly increases with temperature, so the vapor head must too;
// and at 212 F water boils at 1 atm (14.696 psi = 33.95 ft of water), a hard
// physical anchor. Pinning the monotonicity and that anchor catches a
// non-monotonic transcription error or a broken boiling point without
// reproducing the full steam table.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNPSHa } from "../../calc-hvac.js";

const TEMPS = [32, 40, 50, 60, 80, 100, 120, 140, 160, 180, 200, 212, 230, 250, 280, 300];
const vaporHeadAt = (water_temp_F) => computeNPSHa({ elevation_ft: 0, water_temp_F }).H_vapor_ft;

test("VAPOR_PRESSURE_F_PSI: vapor head rises monotonically with temperature, with a 212 F boiling anchor", () => {
  let prev = null;
  for (const T of TEMPS) {
    const hv = vaporHeadAt(T);
    assert.ok(hv > 0, `vapor head ${hv} at ${T} F not positive`);
    if (prev !== null) assert.ok(hv > prev, `vapor head does not increase from ${prev} to ${hv} at ${T} F`);
    prev = hv;
  }
  // At 212 F, water's saturation pressure is 1 atm = 14.696 psi = 33.95 ft of water.
  assert.ok(Math.abs(vaporHeadAt(212) - 14.696 * 2.31) < 0.1, `vapor head at 212 F (${vaporHeadAt(212)}) not ~33.95 ft (1 atm)`);
});
