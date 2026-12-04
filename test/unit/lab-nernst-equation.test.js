import test from "node:test";
import assert from "node:assert/strict";
import { computeNernstEquation as compute } from "../../calc-lab.js";

// Expected values authored from the Nernst equation E = E0 - (RT/nF) ln Q, with
// R = 8.314 J/(mol K), F = 96485 C/mol, and temperature in kelvin. The per-decade
// slope is RT ln(10)/(nF), which at 25 C is 0.05916/n volts.
const R = 8.314, F = 96485;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a Daniell cell (E0=1.10 V, n=2) with Q=0.01 rises to ~1.16 V", () => {
  const T = 25 + 273.15;
  const E = 1.10 - (R * T / (2 * F)) * Math.log(0.01);
  const r = compute({ standard_potential_v: 1.10, electrons_n: 2, reaction_quotient: 0.01, temperature_c: 25 });
  assert.ok(near(r.cell_potential_v, E)); // 1.159 V
  assert.ok(Math.abs(r.cell_potential_v - 1.16) < 0.005);
  assert.ok(near(r.nernst_slope_v, R * T * Math.log(10) / (2 * F))); // 0.02958 V = 0.05916/2
  assert.ok(Math.abs(r.nernst_slope_v - 0.05916 / 2) < 1e-4);
});

test("at standard conditions (Q=1) the cell potential equals E0", () => {
  const r = compute({ standard_potential_v: 1.10, electrons_n: 2, reaction_quotient: 1, temperature_c: 25 });
  assert.ok(near(r.cell_potential_v, 1.10)); // ln(1) = 0
});
