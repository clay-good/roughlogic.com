import test from "node:test";
import assert from "node:assert/strict";
import { computeGasZFactor as compute } from "../../calc-oilgas.js";

// Expected values authored from the published gas-compressibility correlations.
// Sutton (1985, SPE 14265) pseudo-criticals from gravity G:
//   Tpc = 169.2 + 349.5 G - 74.0 G^2  (degR),  Ppc = 756.8 - 131.0 G - 3.6 G^2 (psia).
// Wichert-Aziz sour correction with A = (CO2+H2S), B = H2S mole fractions:
//   eps = 120 (A^0.9 - A^1.6) + 15 (B^0.5 - B^4); Tpc' = Tpc - eps;
//   Ppc' = Ppc Tpc' / (Tpc + B(1-B) eps).
// Reduced props Tpr = T/Tpc', Ppr = P/Ppc'; density = P G M_air / (Z R T);
// Bg = Z T P_std / (P T_std). Z itself comes from Dranchuk-Abou-Kassem.
const ATM = 14.7, ROFF = 459.67, R = 10.7316, MAIR = 28.964, PSTD = 14.696, TSTD = 519.67;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("sweet 0.65-gravity gas at 2000 psig, 150 F", () => {
  const G = 0.65;
  const r = compute({ gas_gravity: 0.65, pressure_psig: 2000, temperature_f: 150 });
  assert.ok(near(r.pressure_psia, 2000 + ATM)); // 2014.7
  assert.ok(near(r.temperature_r, 150 + ROFF)); // 609.67
  // No sour gas -> Wichert-Aziz correction is zero; criticals are Sutton's.
  assert.equal(r.epsilon_r, 0);
  assert.ok(near(r.tpc_used_r, 169.2 + 349.5 * G - 74.0 * G * G)); // 365.11
  assert.ok(near(r.ppc_used_psia, 756.8 - 131.0 * G - 3.6 * G * G)); // 670.129
  assert.ok(near(r.tpr, (150 + ROFF) / (169.2 + 349.5 * G - 74.0 * G * G))); // 1.6698
  assert.ok(near(r.ppr, (2000 + ATM) / (756.8 - 131.0 * G - 3.6 * G * G))); // 3.0064
  // Z dips below 1 at this moderate pressure (gas packs tighter than ideal).
  assert.ok(r.z > 0.8 && r.z < 1.0);
  // Density and Bg follow the real-gas law from the reported Z.
  assert.ok(near(r.density_lb_ft3, r.pressure_psia * G * MAIR / (r.z * R * r.temperature_r)));
  assert.ok(near(r.bg_ft3_scf, r.z * r.temperature_r * PSTD / (r.pressure_psia * TSTD)));
});

test("sour gas: Wichert-Aziz pulls the pseudo-critical temperature down", () => {
  const G = 0.7;
  const A = (10 + 20) / 100, B = 20 / 100;
  const eps = 120 * (A ** 0.9 - A ** 1.6) + 15 * (B ** 0.5 - B ** 4);
  const tpc = 169.2 + 349.5 * G - 74.0 * G * G;
  const ppc = 756.8 - 131.0 * G - 3.6 * G * G;
  const r = compute({ gas_gravity: 0.7, pressure_psig: 3000, temperature_f: 200, co2_pct: 10, h2s_pct: 20 });
  assert.ok(near(r.epsilon_r, eps)); // ~29.81 degR
  assert.ok(near(r.tpc_used_r, tpc - eps)); // 347.78, below the sweet value
  assert.ok(near(r.ppc_used_psia, ppc * (tpc - eps) / (tpc + B * (1 - B) * eps))); // 603.35
  assert.ok(r.z > 0 && r.z < 1.1);
});
