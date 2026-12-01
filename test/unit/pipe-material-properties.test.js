// Pipe material properties (CTE, modulus): value + consistency hold (calc-plumbing.js).
//
// THERMAL_EXPANSION_COEFFICIENTS carries each pipe material's linear CTE
// (alpha_per_F), modulus of elasticity (E_psi), and allowable stress (S_a_psi);
// PIPE_ELASTIC_PROPERTIES is a second copy of the modulus. The mutation screen
// (docs/table-mutation-screen.md) found 14 of 21 (expansion) and 3 of 6 (elastic)
// numbers held by no test. These drive thermal-growth and water-hammer sizing.
//
// Value-pinned from the standards (not the code): the linear CTEs (same standard
// values held for calc-pipefit's _PIPE_ALPHA) and the metal moduli, which are
// textbook engineering constants (steel 30e6, copper 17e6, ductile iron 24e6,
// aluminum 10e6 psi). The plastic moduli and allowable stresses are manufacturer-
// typical (so noted in the table), so they are bounded and ordered rather than
// pinned. The two modulus copies must agree. Both tables are exported.

import { test } from "node:test";
import assert from "node:assert/strict";

import { THERMAL_EXPANSION_COEFFICIENTS as TEC, PIPE_ELASTIC_PROPERTIES as PEP } from "../../calc-plumbing.js";

// Standard linear CTE, per deg F.
const ALPHA = {
  copper: 9.4e-6, pex: 1.1e-4, cpvc: 3.4e-5, steel: 6.5e-6,
  ductile_iron: 6.2e-6, aluminum: 1.28e-5, pvc: 3.0e-5,
};
// Textbook modulus of elasticity for the metals (psi).
const METAL_E = { copper: 17e6, steel: 30e6, ductile_iron: 24e6, aluminum: 10e6 };

const METALS = ["copper", "steel", "ductile_iron", "aluminum"];
const PLASTICS = ["pex", "cpvc", "pvc"];

test("pipe CTEs match the standard material values", () => {
  for (const [m, a] of Object.entries(ALPHA)) {
    assert.equal(TEC[m].alpha_per_F, a, `${m} alpha_per_F`);
  }
});

test("metal pipe moduli match the textbook engineering constants", () => {
  for (const [m, E] of Object.entries(METAL_E)) {
    assert.equal(TEC[m].E_psi, E, `${m} E_psi`);
  }
});

test("the two modulus copies agree for every shared material", () => {
  for (const m of Object.keys(PEP)) {
    assert.equal(PEP[m].E_psi, TEC[m].E_psi, `${m}: PIPE_ELASTIC_PROPERTIES vs THERMAL_EXPANSION_COEFFICIENTS`);
  }
});

test("metals are far stiffer and far less thermally active than plastics", () => {
  const minMetalE = Math.min(...METALS.map((m) => TEC[m].E_psi));
  const maxPlasticE = Math.max(...PLASTICS.map((m) => TEC[m].E_psi));
  assert.ok(minMetalE > maxPlasticE, "every metal modulus should exceed every plastic modulus");
  const maxMetalAlpha = Math.max(...METALS.map((m) => TEC[m].alpha_per_F));
  const minPlasticAlpha = Math.min(...PLASTICS.map((m) => TEC[m].alpha_per_F));
  assert.ok(maxMetalAlpha < minPlasticAlpha, "every metal CTE should be below every plastic CTE");
  // All properties are physically positive.
  for (const [m, v] of Object.entries(TEC)) {
    assert.ok(v.alpha_per_F > 0 && v.E_psi > 0 && v.S_a_psi > 0, `${m}: a property is not positive`);
  }
});
