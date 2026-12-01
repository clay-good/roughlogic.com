// Fuel-gas properties: value + physical-invariant hold (calc-gas.js).
//
// GAS_PROPERTIES holds the specific gravity and higher heating value of natural
// gas and propane, used to size gas piping and estimate leak rates. The mutation
// screen (docs/table-mutation-screen.md) found 1 of its 4 numbers held by no
// test. Expected values are authored from the standard NFPA 54 reference figures
// (natural gas 0.60 SG / 1030 Btu/ft^3; propane 1.52 SG / 2516 Btu/ft^3), not
// copied from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { GAS_PROPERTIES } from "../../calc-gas.js";

test("fuel-gas properties match the standard NFPA 54 reference values", () => {
  assert.equal(GAS_PROPERTIES.natural_gas.specific_gravity, 0.6);
  assert.equal(GAS_PROPERTIES.natural_gas.heating_value_btu_ft3, 1030);
  assert.equal(GAS_PROPERTIES.propane.specific_gravity, 1.52);
  assert.equal(GAS_PROPERTIES.propane.heating_value_btu_ft3, 2516);
});

test("fuel-gas specific gravities keep the right side of air (leak behavior)", () => {
  // Natural gas is lighter than air (rises); propane is heavier (pools low).
  // This drives leak-safety guidance, so the inequality must hold.
  assert.ok(GAS_PROPERTIES.natural_gas.specific_gravity < 1, "natural gas should be lighter than air");
  assert.ok(GAS_PROPERTIES.propane.specific_gravity > 1, "propane should be heavier than air");
});

test("propane carries more energy and mass per cubic foot than natural gas", () => {
  assert.ok(
    GAS_PROPERTIES.propane.heating_value_btu_ft3 > GAS_PROPERTIES.natural_gas.heating_value_btu_ft3,
    "propane heating value per ft^3 should exceed natural gas",
  );
  assert.ok(
    GAS_PROPERTIES.propane.specific_gravity > GAS_PROPERTIES.natural_gas.specific_gravity,
    "propane specific gravity should exceed natural gas",
  );
});
