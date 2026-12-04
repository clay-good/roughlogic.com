// Harmonic parallel-resonance order: value-pin (calc-powerquality.js).
//
// computeHarmonicResonance: the PF-capacitor parallel-resonance order h = sqrt(MVA_sc / MVAR_cap)
//   (IEEE 519 / IEEE 1531). The order is flagged when within 0.5 of the 5th/7th/11th/13th harmonic.
//   Expected values authored from that relation, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHarmonicResonance as compute } from "../../calc-powerquality.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 MVA short-circuit, 1.2 MVAR bank -> order ~12.9, near the 13th", () => {
  const r = compute({ short_circuit_mva: 200, cap_bank_mvar: 1.2 });
  assert.ok(near(r.h_resonant, Math.sqrt(200 / 1.2)), "sqrt(MVA_sc / MVAR_cap) ~ 12.91");
  assert.equal(r.near_harmonic, 13, "within 0.5 of the 13th");
});

test("a bigger bank lowers the order onto the 5th (sqrt(200/8) = 5 exactly)", () => {
  const r = compute({ short_circuit_mva: 200, cap_bank_mvar: 8 });
  assert.ok(near(r.h_resonant, 5));
  assert.equal(r.near_harmonic, 5, "lands squarely on the 5th harmonic");
});

test("an order clear of the common harmonics flags nothing", () => {
  const r = compute({ short_circuit_mva: 200, cap_bank_mvar: 3.2 }); // sqrt(62.5) = 7.906, >0.5 from 7 and 11
  assert.ok(near(r.h_resonant, Math.sqrt(200 / 3.2)));
  assert.equal(r.near_harmonic, null);
});
