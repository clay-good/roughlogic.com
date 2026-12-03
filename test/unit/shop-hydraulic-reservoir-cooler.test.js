// Hydraulic system heat load, reservoir size, and cooler duty: value-pin (calc-shop.js).
//
// computeHydraulicReservoirCooler is standard fluid-power heat accounting:
//   hydraulic hp = gpm x psi / 1714 ; input hp = hydraulic / pump efficiency
//   heat hp = input x heat fraction ; heat BTU/hr = heat hp x 2545
//   reservoir gal = gpm x multiplier ; cooler duty = max(0, heat - reservoir dissipation)
// Only the generic sweeps drove it. The 1714 and 2545 constants and the dwell-time reservoir
// rule are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydraulicReservoirCooler } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 gpm at 2,000 psi, 85% pump, 25% heat -> 17,469 BTU/hr, 60 gal, 13,469 cooler", () => {
  const r = computeHydraulicReservoirCooler({ pump_gpm: 20, pressure_psi: 2000, pump_efficiency: 0.85, heat_fraction: 0.25, reservoir_multiplier: 3, reservoir_dissipation_btu_hr: 4000 });
  assert.ok(near(r.hydraulic_hp, 20 * 2000 / 1714), "hydraulic hp = gpm psi / 1714");
  assert.ok(near(r.hydraulic_hp, 23.337222870478413));
  assert.ok(near(r.input_hp, r.hydraulic_hp / 0.85), "input = hydraulic / pump efficiency");
  assert.ok(near(r.heat_hp, r.input_hp * 0.25), "heat hp = input x heat fraction");
  assert.ok(near(r.heat_btu_hr, r.heat_hp * 2545), "BTU/hr = heat hp x 2545");
  assert.ok(near(r.heat_btu_hr, 17468.597707461046));
  assert.ok(near(r.reservoir_gal, 20 * 3), "reservoir = gpm x multiplier = 60 gal");
  assert.ok(near(r.cooler_duty_btu_hr, 17468.597707461046 - 4000), "cooler = heat - reservoir dissipation");
  assert.ok(near(r.cooler_duty_btu_hr, 13468.597707461046));
});

test("A lower heat fraction cuts the rejection proportionally", () => {
  const q25 = computeHydraulicReservoirCooler({ pump_gpm: 20, pressure_psi: 2000, heat_fraction: 0.25, reservoir_dissipation_btu_hr: 0 });
  const q15 = computeHydraulicReservoirCooler({ pump_gpm: 20, pressure_psi: 2000, heat_fraction: 0.15, reservoir_dissipation_btu_hr: 0 });
  assert.ok(near(q15.heat_btu_hr, q25.heat_btu_hr * 0.15 / 0.25), "15% vs 25% heat -> 0.6x the load");
});

test("When the reservoir sheds the whole load, cooler duty floors at zero", () => {
  const r = computeHydraulicReservoirCooler({ pump_gpm: 20, pressure_psi: 2000, heat_fraction: 0.25, reservoir_dissipation_btu_hr: 50000 });
  assert.equal(r.cooler_duty_btu_hr, 0, "dissipation above the heat load -> no cooler needed, not negative");
});

test("Guards: non-positive flow/pressure and out-of-range efficiency/fraction are refused", () => {
  assert.ok(computeHydraulicReservoirCooler({ pump_gpm: 0, pressure_psi: 2000 }).error, "zero flow refused");
  assert.ok(computeHydraulicReservoirCooler({ pump_gpm: 20, pressure_psi: 0 }).error, "zero pressure refused");
  assert.ok(computeHydraulicReservoirCooler({ pump_gpm: 20, pressure_psi: 2000, pump_efficiency: 1.5 }).error, "efficiency > 1 refused");
  assert.ok(computeHydraulicReservoirCooler({ pump_gpm: 20, pressure_psi: 2000, heat_fraction: 0 }).error, "zero heat fraction refused");
});
