// Fuel-gas heating values (service copy): value hold (calc-service.js).
//
// GAS_HEATING_VALUE holds the heating value (Btu/ft^3) of natural gas and
// propane, used to turn a connected appliance load into a volumetric demand
// (CFH). The mutation screen (docs/table-mutation-screen.md) found 1 of its 2
// numbers held by no test. This is a separate copy from calc-gas GAS_PROPERTIES,
// so it can drift on its own.
//
// The expected values are the standard nominal heating values (natural gas
// ~1,000 Btu/ft^3, propane 2,516 Btu/ft^3), authored from the convention rather
// than copied from the code. The table is internal, so each is driven through
// computeGasApplianceDemand, which returns the heating_value used.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGasApplianceDemand } from "../../calc-service.js";

const hvOf = (fuel) => computeGasApplianceDemand({ appliances: [100000], fuel }).heating_value;

test("fuel-gas heating values match the standard nominal figures", () => {
  assert.equal(hvOf("natural_gas"), 1000);
  assert.equal(hvOf("propane"), 2516);
});

test("propane carries more energy per cubic foot than natural gas", () => {
  assert.ok(hvOf("propane") > hvOf("natural_gas"), "propane heating value should exceed natural gas");
});
