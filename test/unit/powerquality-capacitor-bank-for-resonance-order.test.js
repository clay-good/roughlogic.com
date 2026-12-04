// Capacitor bank for a target resonance order: value-pin (calc-powerquality.js).
//
// computeCapacitorBankForResonanceOrder: the parallel-resonance relation h = sqrt(MVA_sc / MVAR_cap)
//   solved for the bank -- MVAR_cap = MVA_sc / h^2 (IEEE 519 / IEEE 1531). Expected value authored from
//   that inverse, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCapacitorBankForResonanceOrder as compute } from "../../calc-powerquality.js";
import { computeHarmonicResonance as forward } from "../../calc-powerquality.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 MVA short-circuit, target order 4.7 (just below the 5th)", () => {
  const r = compute({ short_circuit_mva: 200, target_resonant_order: 4.7 });
  assert.ok(near(r.max_cap_bank_mvar, 200 / (4.7 * 4.7)), "MVA_sc / h^2 ~ 9.05 MVAR");
});

test("round-trips with the forward resonance tile", () => {
  const bank = compute({ short_circuit_mva: 200, target_resonant_order: 6 }).max_cap_bank_mvar;
  const order = forward({ short_circuit_mva: 200, cap_bank_mvar: bank }).h_resonant;
  assert.ok(near(order, 6), "the bank that targets order 6 resonates at order 6");
});
