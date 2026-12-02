// IFGC low-pressure pipe-sizing Cr factors: value hold (calc-gas.js).
//
// _IFGC_CR holds the pressure-drop factor Cr for the IFGC low-pressure (< 1.5 psi)
// gas-pipe sizing equation, by gas. The mutation screen
// (docs/table-mutation-screen.md) found both numbers held by no test. A wrong Cr
// mis-sizes the gas pipe: too small a factor over-states capacity and undersizes
// the pipe (appliance starvation), too large over-sizes it.
//
// The expected factors are authored from the IFGC Chapter 4 low-pressure table
// (confirmed against the 2006 IFGC: Cr = 0.6094 natural gas, 1.2462 undiluted
// propane), not copied from the code. _IFGC_CR is internal but it feeds the
// exported ifgcLowPressureFlow via computeGasPipeSizing, so the table-driven
// capacity is cross-checked against the formula run with the standard Cr.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGasPipeSizing, ifgcLowPressureFlow, SCH40_ID_IN } from "../../calc-gas.js";

// IFGC Chapter 4 low-pressure equation Cr factors.
const IFGC_CR = { natural_gas: 0.6094, propane: 1.2462 };

test("IFGC: the table-driven capacity matches the formula run with the standard Cr", () => {
  // The sizing tool uses the Schedule 40 internal diameter for a nominal size.
  const d = SCH40_ID_IN["2"];
  for (const [gas, cr] of Object.entries(IFGC_CR)) {
    // A small load so the single 2 in candidate clears, giving its capacity at 2 in.
    const r = computeGasPipeSizing({ btu_load: 50000, length_ft: 50, gas, dP_in_wc: 0.5, candidate_sizes: ["2"] });
    assert.equal(r.recommended_size, "2", `${gas} picks the 2 in pipe`);
    const expected = ifgcLowPressureFlow({ d_in: d, dP_in_wc: 0.5, cr: cr, L_ft: 50 });
    assert.ok(Math.abs(r.capacity_cfh - expected) < 1e-6, `${gas} capacity ${r.capacity_cfh} != ${expected} (Cr ${cr})`);
  }
});

test("IFGC: propane's Cr exceeds natural gas's, so an identical pipe carries less propane", () => {
  assert.ok(IFGC_CR.propane > IFGC_CR.natural_gas, "propane Cr > natural gas Cr");
  // Same 2 in pipe, dP and length: the table's larger propane Cr yields a lower
  // volumetric capacity than natural gas (capacity falls as Cr rises).
  const cap = (gas) =>
    computeGasPipeSizing({ btu_load: 50000, length_ft: 50, gas, dP_in_wc: 0.5, candidate_sizes: ["2"] }).capacity_cfh;
  assert.ok(cap("propane") < cap("natural_gas"), "the 2 in pipe carries less propane than natural gas by volume");
});
