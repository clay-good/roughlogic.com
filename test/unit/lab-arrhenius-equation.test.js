// Arrhenius activation energy: value-pin (calc-lab.js).
//
// computeArrheniusEquation recovers the activation energy from two rate-constant
// measurements: Ea = R*ln(k2/k1) / (1/T1 - 1/T2), with R = 8.314 J/(mol*K) and
// the temperatures in kelvin; it also returns the pre-exponential A = k1*exp(Ea/
// (R*T1)) and the Q10 temperature coefficient (k2/k1)^(10/dT). Only the generic
// bounds sweeps drove it; no test pinned the physics. Values are authored here
// from the Arrhenius equation, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeArrheniusEquation } from "../../calc-lab.js";

const R = 8.314;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
// Independent re-derivation of Ea from first principles (kelvin conversion included).
const eaFromScratch = (k1, t1c, k2, t2c) => {
  const T1 = t1c + 273.15, T2 = t2c + 273.15;
  return (R * Math.log(k2 / k1)) / (1 / T1 - 1 / T2);
};

test("Arrhenius: Ea = R*ln(k2/k1) / (1/T1 - 1/T2), with T in kelvin", () => {
  const r = computeArrheniusEquation({ k1: 1.0, temp1_c: 25, k2: 2.0, temp2_c: 35 });
  assert.ok(near(r.ea_j_mol, eaFromScratch(1.0, 25, 2.0, 35)), "Ea in J/mol");
  assert.ok(near(r.ea_kj_mol, r.ea_j_mol / 1000), "kJ = J/1000");
  // A rate that doubles from 25 to 35 C has Ea ~ 52.9 kJ/mol (the documented value).
  assert.ok(Math.abs(r.ea_kj_mol - 52.9) < 0.1, `Ea ~52.9 kJ/mol, got ${r.ea_kj_mol}`);
});

test("Arrhenius: the kelvin conversion matters (Celsius alone would give a different Ea)", () => {
  const r = computeArrheniusEquation({ k1: 1.0, temp1_c: 25, k2: 3.0, temp2_c: 45 });
  assert.ok(near(r.ea_j_mol, eaFromScratch(1.0, 25, 3.0, 45)), "uses kelvin, not Celsius");
});

test("Arrhenius: the pre-exponential A = k1*exp(Ea/(R*T1))", () => {
  const r = computeArrheniusEquation({ k1: 1.5, temp1_c: 20, k2: 4.5, temp2_c: 50 });
  const T1 = 20 + 273.15;
  assert.ok(near(r.pre_exponential_a, 1.5 * Math.exp(r.ea_j_mol / (R * T1))), "A from k1, Ea, T1");
});

test("Arrhenius: Q10 = (k2/k1)^(10/dT); a doubling per 10 C is Q10 = 2", () => {
  assert.ok(near(computeArrheniusEquation({ k1: 1, temp1_c: 25, k2: 2, temp2_c: 35 }).q10, 2), "double per 10 C -> 2");
  const r = computeArrheniusEquation({ k1: 1, temp1_c: 20, k2: 4, temp2_c: 40 });
  assert.ok(near(r.q10, Math.pow(4 / 1, 10 / 20)), "general Q10"); // 4^(10/20) = 2
});

test("Arrhenius: a higher activation energy is more temperature-sensitive (higher Q10)", () => {
  const gentle = computeArrheniusEquation({ k1: 1, temp1_c: 25, k2: 1.5, temp2_c: 35 });
  const steep = computeArrheniusEquation({ k1: 1, temp1_c: 25, k2: 3.0, temp2_c: 35 });
  assert.ok(steep.ea_j_mol > gentle.ea_j_mol && steep.q10 > gentle.q10, "steeper rate rise -> higher Ea and Q10");
});

test("Arrhenius: invalid inputs are refused", () => {
  assert.ok(computeArrheniusEquation({ k1: 1, temp1_c: 25, k2: 2, temp2_c: 25 }).error, "equal temperatures");
  assert.ok(computeArrheniusEquation({ k1: 0, temp1_c: 25, k2: 2, temp2_c: 35 }).error, "k1 not positive");
  assert.ok(computeArrheniusEquation({ k1: 1, temp1_c: 25, k2: -2, temp2_c: 35 }).error, "k2 not positive");
  assert.ok(computeArrheniusEquation({ k1: 1, temp1_c: "", k2: 2, temp2_c: 35 }).error, "blank temperature");
});
