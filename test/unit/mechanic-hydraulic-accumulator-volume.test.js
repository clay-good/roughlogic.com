// Hydraulic accumulator usable oil volume (Boyle / NFPA): value-pin (calc-mechanic.js).
//
// computeHydraulicAccumulatorVolume is the gas-law delta between working pressures:
//   dV = V0[(P0/P1)^(1/n) - (P0/P2)^(1/n)], ABSOLUTE pressures (gauge + 14.7)
//   n = 1 isothermal (slow), 1.4 adiabatic (fast); precharge must sit at/below P1
// Only the generic sweeps drove it. The absolute-pressure conversion, the (1/n) exponent, and the
// n = 1 / 1.4 process split are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydraulicAccumulatorVolume } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const ATM = 14.7;

test("1 gal, 1500 precharge, 1600-3000 band, isothermal -> 0.436 gal usable (43.6%)", () => {
  const r = computeHydraulicAccumulatorVolume({ accumulator_size_gal: 1, precharge_psig: 1500, min_pressure_psig: 1600, max_pressure_psig: 3000, gas_process: "isothermal" });
  const P0 = 1500 + ATM, P1 = 1600 + ATM, P2 = 3000 + ATM;
  assert.equal(r.polytropic_n, 1);
  assert.ok(near(r.usable_volume_gal, 1 * (P0 / P1 - P0 / P2)), "dV = V0[(P0/P1) - (P0/P2)] at n=1");
  assert.ok(near(r.usable_volume_gal, 0.4356309376062003));
  assert.ok(near(r.utilization_pct, r.usable_volume_gal / 1 * 100));
  assert.ok(near(r.precharge_op_psig, 1500), "no temp difference -> precharge unchanged");
});

test("A fast (adiabatic, n=1.4) cycle stores LESS oil than a slow (isothermal) one", () => {
  const iso = computeHydraulicAccumulatorVolume({ accumulator_size_gal: 1, precharge_psig: 1500, min_pressure_psig: 1600, max_pressure_psig: 3000, gas_process: "isothermal" });
  const adi = computeHydraulicAccumulatorVolume({ accumulator_size_gal: 1, precharge_psig: 1500, min_pressure_psig: 1600, max_pressure_psig: 3000, gas_process: "adiabatic" });
  assert.equal(adi.polytropic_n, 1.4);
  const P0 = 1500 + ATM, P1 = 1600 + ATM, P2 = 3000 + ATM;
  assert.ok(near(adi.usable_volume_gal, 1 * (Math.pow(P0 / P1, 1 / 1.4) - Math.pow(P0 / P2, 1 / 1.4))));
  assert.ok(adi.usable_volume_gal < iso.usable_volume_gal, "the heated gas stores less");
});

test("Usable volume scales with accumulator size at the same pressures", () => {
  const one = computeHydraulicAccumulatorVolume({ accumulator_size_gal: 1, precharge_psig: 1500, min_pressure_psig: 1600, max_pressure_psig: 3000 });
  const five = computeHydraulicAccumulatorVolume({ accumulator_size_gal: 5, precharge_psig: 1500, min_pressure_psig: 1600, max_pressure_psig: 3000 });
  assert.ok(near(five.usable_volume_gal, 5 * one.usable_volume_gal), "5 gal shell -> 5x the usable oil");
});

test("Guards: precharge above the minimum working pressure, and P2 not above P1, are refused", () => {
  assert.ok(computeHydraulicAccumulatorVolume({ accumulator_size_gal: 1, precharge_psig: 1700, min_pressure_psig: 1600, max_pressure_psig: 3000 }).error, "precharge above P1 holds no oil at P1, refused");
  assert.ok(computeHydraulicAccumulatorVolume({ accumulator_size_gal: 1, precharge_psig: 1500, min_pressure_psig: 2000, max_pressure_psig: 2000 }).error, "P2 = P1 refused");
  assert.ok(computeHydraulicAccumulatorVolume({ accumulator_size_gal: 0, precharge_psig: 1500, min_pressure_psig: 1600, max_pressure_psig: 3000 }).error, "zero size refused");
});
