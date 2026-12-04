import test from "node:test";
import assert from "node:assert/strict";
import { computeClausiusClapeyron as compute } from "../../calc-lab.js";

// Expected values authored from the Clausius-Clapeyron equation:
//   ln(P2/P1) = -(dHvap/R)(1/T2 - 1/T1), so dHvap = R ln(P2/P1) / (1/T1 - 1/T2),
// with R = 8.314 J/(mol K) and temperatures in kelvin. Only the pressure ratio
// enters, so any consistent pressure unit works. The slope of a ln P vs 1/T plot
// is -dHvap/R.
const R = 8.314;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("water from 760 mmHg at 100 C to 525.9 mmHg at 90 C -> ~41.5 kJ/mol", () => {
  const T1 = 100 + 273.15, T2 = 90 + 273.15;
  const dH = R * Math.log(525.9 / 760) / (1 / T1 - 1 / T2);
  const r = compute({ pressure1: 760, temp1_c: 100, pressure2: 525.9, temp2_c: 90 });
  assert.ok(near(r.enthalpy_j_mol, dH)); // 41,483 J/mol
  assert.ok(near(r.enthalpy_kj_mol, dH / 1000)); // 41.48 kJ/mol, near the tabulated 40.7
  assert.ok(Math.abs(r.enthalpy_kj_mol - 41.5) < 0.1);
  assert.ok(near(r.slope_k, -dH / R)); // -4989.6, the ln P vs 1/T slope
});
