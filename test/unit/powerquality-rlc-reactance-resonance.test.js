// Series R-L-C reactance, impedance, and resonance: value-pin (calc-powerquality.js).
//
// computeRlcReactanceResonance: the base AC-circuit relations. XL = 2 pi f L, XC = 1/(2 pi f C),
//   Z = sqrt(R^2 + (XL - XC)^2), f0 = 1/(2 pi sqrt(L C)), power factor = R/Z. Expected values authored
//   from those relations, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRlcReactanceResonance as compute } from "../../calc-powerquality.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("60 Hz, 10 ohm, 0.05 H, 50 uF branch", () => {
  const r = compute({ frequency_hz: 60, resistance_ohm: 10, inductance_h: 0.05, capacitance_uf: 50 });
  const w = 2 * Math.PI * 60;
  const xl = w * 0.05;
  const xc = 1 / (w * 50e-6);
  const z = Math.sqrt(100 + (xl - xc) ** 2);
  assert.ok(near(r.inductive_reactance_ohm, xl), "2 pi f L ~ 18.85 ohm");
  assert.ok(near(r.capacitive_reactance_ohm, xc), "1/(2 pi f C) ~ 53.05 ohm");
  assert.ok(near(r.net_reactance_ohm, xl - xc), "net ~ -34.2 ohm");
  assert.ok(near(r.impedance_ohm, z), "sqrt(R^2 + X^2) ~ 35.63 ohm");
  assert.ok(near(r.resonant_frequency_hz, 1 / (2 * Math.PI * Math.sqrt(0.05 * 50e-6))), "f0 ~ 100.66 Hz");
  assert.ok(near(r.power_factor, 10 / z), "R/Z ~ 0.281");
  assert.equal(r.character, "capacitive (leading)", "XC > XL below resonance");
});

test("at the resonant frequency the reactances cancel and Z collapses to R", () => {
  const f0 = 1 / (2 * Math.PI * Math.sqrt(0.05 * 50e-6));
  const r = compute({ frequency_hz: f0, resistance_ohm: 10, inductance_h: 0.05, capacitance_uf: 50 });
  assert.ok(near(r.net_reactance_ohm, 0, 1e-6), "XL = XC at f0");
  assert.ok(near(r.impedance_ohm, 10, 1e-6), "Z = R");
  assert.equal(r.character, "resonant (XL = XC)");
});
