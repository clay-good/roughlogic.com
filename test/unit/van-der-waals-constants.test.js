// Van der Waals constants: value check (calc-lab.js).
//
// _VDW_CONSTANTS holds the van der Waals a and b for each gas (CRC Handbook of
// Chemistry & Physics). The mutation screen (docs/table-mutation-screen.md)
// found most of its values held by no test. Unlike the empirical tables, these
// are published physical constants, so the values are authored here from the
// CRC Handbook (a in L^2*bar/mol^2, b in L/mol), not copied from the code.
//
// computeVanDerWaals returns the real-gas pressure
//   P = nRT/(V - nb) - a*n^2/V^2   (with a converted bar -> atm),
// which depends on both a and b. Driving two volumes per gas pins both: a
// change to either constant moves the computed pressure.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVanDerWaals } from "../../calc-lab.js";

const R = 0.0820573;       // L*atm/(mol*K), as the module uses
const BAR_PER_ATM = 1.01325;

// CRC Handbook van der Waals constants: gas -> [a (L^2*bar/mol^2), b (L/mol)].
const CRC = {
  helium: [0.0346, 0.0238],
  hydrogen: [0.2476, 0.02661],
  nitrogen: [1.370, 0.0387],
  oxygen: [1.382, 0.03186],
  air: [1.358, 0.0364],
  "carbon-dioxide": [3.640, 0.04267],
  methane: [2.283, 0.04278],
  ammonia: [4.225, 0.03707],
  "water-vapor": [5.536, 0.03049],
};

const expectedPressureAtm = (aBar, b, n, V, Tk) => (n * R * Tk) / (V - n * b) - (aBar / BAR_PER_ATM) * (n * n) / (V * V);
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

test("CRC Handbook: computeVanDerWaals uses the published a and b for every gas", () => {
  const Tc = 25, Tk = Tc + 273.15;
  for (const [gas, [aBar, b]] of Object.entries(CRC)) {
    for (const V of [2, 5]) {
      const r = computeVanDerWaals({ gas, moles: 1, volume_l: V, temperature_c: Tc });
      assert.ok(!r.error, `${gas} V=${V}: ${r.error || "ok"}`);
      assert.ok(near(r.pressure_real_atm, expectedPressureAtm(aBar, b, 1, V, Tk)), `${gas} V=${V}: real pressure ${r.pressure_real_atm} != ${expectedPressureAtm(aBar, b, 1, V, Tk)}`);
    }
  }
});
