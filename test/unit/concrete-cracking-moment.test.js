// Concrete cracking moment (ACI 318-19): value-pin (calc-concrete.js).
//
// computeConcreteCrackingMoment is ACI 318-19 Mcr = fr*Ig/yt for a gross
// rectangular section: the modulus of rupture fr = 7.5*lambda*sqrt(f'c)
// (§19.2.3.1), the gross section modulus S = b*h^2/6, and Mcr = fr*S. Only the
// generic bounds sweeps drove it; no test pinned the values. They are the ACI
// formulas, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteCrackingMoment } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Modulus of rupture fr = 7.5*lambda*sqrt(f'c) (ACI 318-19 §19.2.3.1)", () => {
  const r = computeConcreteCrackingMoment({ b_in: 12, h_in: 20, fc_psi: 4000, lambda: 1.0 });
  assert.ok(near(r.fr_psi, 7.5 * 1.0 * Math.sqrt(4000)), "fr = 7.5 sqrt(f'c)");
  // 7.5*sqrt(4000) ~ 474 psi.
  assert.ok(Math.abs(r.fr_psi - 474.3) < 0.1, `~474 psi, got ${r.fr_psi}`);
  // All-lightweight (lambda 0.75) drops fr to 0.75 of the normalweight value.
  const lw = computeConcreteCrackingMoment({ b_in: 12, h_in: 20, fc_psi: 4000, lambda: 0.75 });
  assert.ok(near(lw.fr_psi, 0.75 * r.fr_psi), "lambda scales fr linearly");
});

test("Gross rectangular section modulus S = b*h^2/6", () => {
  const r = computeConcreteCrackingMoment({ b_in: 12, h_in: 20, fc_psi: 4000, lambda: 1.0 });
  assert.ok(near(r.sm_in3, (12 * 20 * 20) / 6), "S = b h^2/6");
  assert.equal(r.sm_in3, 800, "12x20 -> 800 in^3");
});

test("Cracking moment Mcr = fr*S, and kip-ft = lb-in/12000", () => {
  const r = computeConcreteCrackingMoment({ b_in: 12, h_in: 20, fc_psi: 4000, lambda: 1.0 });
  assert.ok(near(r.mcr_lbin, r.fr_psi * r.sm_in3), "Mcr = fr S (lb-in)");
  assert.ok(near(r.mcr_kipft, r.mcr_lbin / 12000), "lb-in / 12000 -> kip-ft");
  // The documented example works out to ~31.6 kip-ft.
  assert.ok(Math.abs(r.mcr_kipft - 31.62) < 0.05, `~31.6 kip-ft, got ${r.mcr_kipft}`);
});

test("Mcr scales with b and with h^2", () => {
  const base = computeConcreteCrackingMoment({ b_in: 12, h_in: 20, fc_psi: 4000, lambda: 1.0 });
  const wide = computeConcreteCrackingMoment({ b_in: 24, h_in: 20, fc_psi: 4000, lambda: 1.0 });
  const deep = computeConcreteCrackingMoment({ b_in: 12, h_in: 40, fc_psi: 4000, lambda: 1.0 });
  assert.ok(near(wide.mcr_lbin, 2 * base.mcr_lbin), "double b -> double Mcr");
  assert.ok(near(deep.mcr_lbin, 4 * base.mcr_lbin), "double h -> 4x Mcr");
});

test("out_of_band flags lambda below 0.75; 0.75 and 1.0 are in band", () => {
  assert.equal(computeConcreteCrackingMoment({ b_in: 12, h_in: 20, fc_psi: 4000, lambda: 0.6 }).out_of_band, true, "0.6 out of band");
  assert.equal(computeConcreteCrackingMoment({ b_in: 12, h_in: 20, fc_psi: 4000, lambda: 0.75 }).out_of_band, false, "0.75 boundary in band");
  assert.equal(computeConcreteCrackingMoment({ b_in: 12, h_in: 20, fc_psi: 4000, lambda: 1.0 }).out_of_band, false, "1.0 in band");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteCrackingMoment({ b_in: 0, h_in: 20, fc_psi: 4000 }).error, "b <= 0");
  assert.ok(computeConcreteCrackingMoment({ b_in: 12, h_in: 0, fc_psi: 4000 }).error, "h <= 0");
  assert.ok(computeConcreteCrackingMoment({ b_in: 12, h_in: 20, fc_psi: 0 }).error, "f'c <= 0");
  assert.ok(computeConcreteCrackingMoment({ b_in: 12, h_in: 20, fc_psi: 4000, lambda: 0 }).error, "lambda <= 0");
  assert.ok(computeConcreteCrackingMoment({ b_in: 12, h_in: 20, fc_psi: 4000, lambda: 1.1 }).error, "lambda > 1");
});
