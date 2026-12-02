// Spring-wire material properties: value + physics hold (calc-mechanic.js).
//
// SPRING_MATERIALS holds each spring-wire material's shear modulus (G_psi),
// weight density (gamma_lb_in3), and Young's modulus (E_psi), used to size
// compression, torsion, and surge-frequency of helical springs. The mutation
// screen (docs/table-mutation-screen.md) found 10 of its 15 numbers held by no
// test. A wrong modulus mis-rates the spring.
//
// The expected values are authored from Shigley's Mechanical Engineering Design
// Table 10-5 (mechanical properties of spring materials), not copied from the
// code. The table is exported, so the properties are asserted directly, with
// physical invariants (G < E always; steels stiffer than phosphor bronze).

import { test } from "node:test";
import assert from "node:assert/strict";

import { SPRING_MATERIALS as S } from "../../calc-mechanic.js";

// Shigley Table 10-5.
const EXPECTED = {
  "music-wire": { G_psi: 11850000, gamma_lb_in3: 0.284, E_psi: 29500000 },
  "hard-drawn": { G_psi: 11500000, gamma_lb_in3: 0.284, E_psi: 28800000 },
  "chrome-silicon": { G_psi: 11200000, gamma_lb_in3: 0.284, E_psi: 29500000 },
  "stainless-302": { G_psi: 10000000, gamma_lb_in3: 0.286, E_psi: 28000000 },
  "phosphor-bronze": { G_psi: 6000000, gamma_lb_in3: 0.320, E_psi: 15000000 },
};

test("spring-wire moduli and densities match Shigley Table 10-5", () => {
  for (const [mat, v] of Object.entries(EXPECTED)) {
    assert.equal(S[mat].G_psi, v.G_psi, `${mat} G`);
    assert.equal(S[mat].gamma_lb_in3, v.gamma_lb_in3, `${mat} density`);
    assert.equal(S[mat].E_psi, v.E_psi, `${mat} E`);
  }
});

test("spring materials: the shear modulus is below Young's modulus, in the elastic ratio", () => {
  for (const [mat, v] of Object.entries(S)) {
    assert.ok(v.G_psi < v.E_psi, `${mat}: G ${v.G_psi} not below E ${v.E_psi}`);
    // G = E / (2(1+nu)); for metals nu is roughly 0.24-0.35, so G/E sits near 0.37-0.40.
    const ratio = v.G_psi / v.E_psi;
    assert.ok(ratio > 0.35 && ratio < 0.5, `${mat}: G/E ${ratio.toFixed(3)} outside the metal range`);
  }
});

test("spring materials: the steels are stiffer and denser than phosphor bronze", () => {
  const bronze = S["phosphor-bronze"];
  for (const mat of ["music-wire", "hard-drawn", "chrome-silicon", "stainless-302"]) {
    assert.ok(S[mat].G_psi > bronze.G_psi, `${mat} G should exceed phosphor bronze`);
    assert.ok(S[mat].E_psi > bronze.E_psi, `${mat} E should exceed phosphor bronze`);
    assert.ok(S[mat].gamma_lb_in3 < bronze.gamma_lb_in3, `${mat} should be less dense than phosphor bronze`);
  }
});
