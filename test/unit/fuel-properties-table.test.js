// Fuel properties (heating value, density): value + ordering hold (calc-mechanic.js).
//
// FUEL_PROPERTIES holds each fuel's lower heating value (Btu/gal) and density
// (lb/gal), used to compare energy content and fuel economy across fuels. The
// mutation screen (docs/table-mutation-screen.md) found 9 of its 12 numbers held
// by no test.
//
// The expected values are authored from the standard DOE Alternative Fuels Data
// Center / GREET fuel-property references, not copied from the code (CNG is per
// gasoline-gallon-equivalent, 5.66 lb). Physical relationships back the values:
// diesel is more energy-dense per gallon than gasoline, E85 less than E10, and
// every value is positive. The table is exported.

import { test } from "node:test";
import assert from "node:assert/strict";

import { FUEL_PROPERTIES as F } from "../../calc-mechanic.js";

// DOE AFDC / GREET fuel properties.
const EXPECTED = {
  gasoline_E10: { lhv_btu_gal: 112000, density_lb_gal: 6.1 },
  gasoline_E85: { lhv_btu_gal: 83950, density_lb_gal: 6.4 },
  diesel_2: { lhv_btu_gal: 128488, density_lb_gal: 7.0 },
  LPG: { lhv_btu_gal: 84250, density_lb_gal: 4.2 },
  CNG: { lhv_btu_gal: 114106, density_lb_gal: 5.66 },
  jet_a: { lhv_btu_gal: 124000, density_lb_gal: 6.7 },
};

test("fuel heating values and densities match the standard references", () => {
  for (const [fuel, v] of Object.entries(EXPECTED)) {
    assert.equal(F[fuel].lhv_btu_gal, v.lhv_btu_gal, `${fuel} LHV`);
    assert.equal(F[fuel].density_lb_gal, v.density_lb_gal, `${fuel} density`);
  }
});

test("fuel energy content follows the physics: diesel > gasoline > E85 per gallon", () => {
  assert.ok(F.diesel_2.lhv_btu_gal > F.gasoline_E10.lhv_btu_gal, "diesel more energy-dense than E10");
  assert.ok(F.gasoline_E10.lhv_btu_gal > F.gasoline_E85.lhv_btu_gal, "E10 more energy-dense than E85");
  // Jet A sits between gasoline and diesel.
  assert.ok(
    F.jet_a.lhv_btu_gal > F.gasoline_E10.lhv_btu_gal && F.jet_a.lhv_btu_gal < F.diesel_2.lhv_btu_gal,
    "Jet A energy density between gasoline and diesel",
  );
  // Diesel is denser than gasoline.
  assert.ok(F.diesel_2.density_lb_gal > F.gasoline_E10.density_lb_gal, "diesel denser than gasoline");
});

test("fuel properties are all physically positive and in a plausible range", () => {
  for (const [fuel, v] of Object.entries(F)) {
    assert.ok(v.lhv_btu_gal > 0, `${fuel}: LHV not positive`);
    assert.ok(v.density_lb_gal > 3 && v.density_lb_gal < 8, `${fuel}: density ${v.density_lb_gal} outside 3-8 lb/gal`);
  }
});
