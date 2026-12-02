// Shaft and fastener material moduli: value + ordering hold (calc-mechanic.js).
//
// SHAFT_MATERIALS (Young's modulus in Pa, density in kg/m^3) and
// FASTENER_MODULUS_PSI (Young's modulus in psi) hold the elastic properties used
// in shaft deflection/critical-speed and fastener-stiffness calculations. The
// mutation screen (docs/table-mutation-screen.md) found 2 of 6 (shaft) and 4 of 5
// (fastener) numbers held by no test.
//
// The expected values are authored from standard engineering material data, not
// copied from the code: steel E = 200 GPa / 30 Mpsi, aluminum 70 GPa / 10 Mpsi,
// and so on. Both tables are exported, so the values are asserted directly, with
// the material ordering as a physical backstop.

import { test } from "node:test";
import assert from "node:assert/strict";

import { SHAFT_MATERIALS, FASTENER_MODULUS_PSI } from "../../calc-mechanic.js";

test("shaft materials match the standard modulus and density", () => {
  assert.equal(SHAFT_MATERIALS.steel.E_pa, 200e9);
  assert.equal(SHAFT_MATERIALS.steel.rho_kg_m3, 7850);
  assert.equal(SHAFT_MATERIALS.aluminum.E_pa, 70e9);
  assert.equal(SHAFT_MATERIALS.aluminum.rho_kg_m3, 2700);
  assert.equal(SHAFT_MATERIALS.carbon.E_pa, 130e9);
  assert.equal(SHAFT_MATERIALS.carbon.rho_kg_m3, 1600);
});

test("shaft materials: steel is the stiffest and densest; aluminum lighter than steel", () => {
  assert.ok(SHAFT_MATERIALS.steel.E_pa > SHAFT_MATERIALS.aluminum.E_pa, "steel stiffer than aluminum");
  assert.ok(SHAFT_MATERIALS.steel.E_pa > SHAFT_MATERIALS.carbon.E_pa, "steel stiffer than the carbon composite");
  assert.ok(SHAFT_MATERIALS.steel.rho_kg_m3 > SHAFT_MATERIALS.aluminum.rho_kg_m3, "steel denser than aluminum");
  for (const [m, v] of Object.entries(SHAFT_MATERIALS)) {
    assert.ok(v.E_pa > 0 && v.rho_kg_m3 > 0, `${m}: a property is not positive`);
  }
});

test("fastener moduli match the standard material values", () => {
  assert.equal(FASTENER_MODULUS_PSI.steel, 30000000);
  assert.equal(FASTENER_MODULUS_PSI.stainless, 28000000);
  assert.equal(FASTENER_MODULUS_PSI.inconel, 31000000);
  assert.equal(FASTENER_MODULUS_PSI.titanium, 16500000);
  assert.equal(FASTENER_MODULUS_PSI.aluminum, 10000000);
});

test("fastener moduli order inconel >= steel > stainless > titanium > aluminum", () => {
  const F = FASTENER_MODULUS_PSI;
  assert.ok(F.inconel >= F.steel, "inconel >= steel");
  assert.ok(F.steel > F.stainless, "steel > stainless");
  assert.ok(F.stainless > F.titanium, "stainless > titanium");
  assert.ok(F.titanium > F.aluminum, "titanium > aluminum");
});
