// Water density vs temperature (Celsius table): value + anomaly hold (calc-plumbing.js).
//
// WATER_DENSITY_C holds liquid-water density (g/mL) by temperature (degC), used
// to size thermal-expansion volume. It is a separate copy from WATER_DENSITY_F
// (held elsewhere), so it can drift on its own. The mutation screen
// (docs/table-mutation-screen.md) found 20 of its 26 numbers held by no test.
//
// The expected densities are authored from the standard water table (CRC), not
// copied from the code. The table is internal, so each is driven through
// computeThermalExpansionVolume, which returns rho from waterDensityAtF
// (interpolated, so a float tolerance applies). The defining feature is the
// density maximum near 4 degC -- the water anomaly -- above which density falls.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThermalExpansionVolume } from "../../calc-plumbing.js";

const toF = (c) => c * 9 / 5 + 32;
// Density (g/mL) at a Celsius temperature, read off the compute function.
const densAtC = (c) =>
  c >= 100
    ? computeThermalExpansionVolume({ volume_gal: 1, cold_f: 32, hot_f: 212 }).rho_hot
    : computeThermalExpansionVolume({ volume_gal: 1, cold_f: toF(c), hot_f: 212 }).rho_cold;

// Standard water density (g/mL) by degC.
const WATER_DENSITY = {
  0: 0.99984, 4: 0.99997, 10: 0.99970, 20: 0.99821, 25: 0.99705, 30: 0.99565,
  40: 0.99222, 50: 0.98803, 60: 0.98320, 70: 0.97778, 80: 0.97181, 90: 0.96535,
  100: 0.95835,
};

test("water density matches the standard table at every temperature", () => {
  for (const [c, d] of Object.entries(WATER_DENSITY)) {
    assert.ok(Math.abs(densAtC(Number(c)) - d) < 1e-6, `${c} degC: ${densAtC(Number(c))} vs ${d}`);
  }
});

test("water density peaks near 4 degC (the density anomaly)", () => {
  assert.ok(densAtC(4) > densAtC(0), "density at 4 degC exceeds 0 degC");
  assert.ok(densAtC(4) > densAtC(10), "density at 4 degC exceeds 10 degC");
  assert.ok(Math.abs(densAtC(4) - 0.99997) < 1e-6, "the maximum is ~0.99997 g/mL");
});

test("above 4 degC the density falls monotonically to boiling", () => {
  const temps = [4, 10, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100];
  let prev = Infinity;
  for (const c of temps) {
    const d = densAtC(c);
    assert.ok(d < prev, `${c} degC: density ${d} did not fall below the cooler point (${prev})`);
    assert.ok(d > 0.95 && d <= 1.0, `${c} degC: density ${d} outside the physical range`);
    prev = d;
  }
});
