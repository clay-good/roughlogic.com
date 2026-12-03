// Wood equilibrium moisture content (USDA Wood Handbook): value-pin (calc-restoration.js).
//
// computeWoodEmc is the Hailwood-Horrobin sorption fit from the USDA Forest Products
// Laboratory Wood Handbook, with T in deg F and h = RH/100:
//   W  = 330 + 0.452 T + 0.00415 T^2
//   K  = 0.791 + 0.000463 T - 0.000000844 T^2
//   K1 = 6.34 + 0.000775 T - 0.0000935 T^2
//   K2 = 1.09 + 0.0284 T - 0.0000904 T^2
//   EMC% = (1800/W) [ Kh/(1-Kh) + (K1 Kh + 2 K1 K2 Kh^2)/(1 + K1 Kh + K1 K2 Kh^2) ],  Kh = K h
// Only the generic sweeps drove it. The four temperature polynomials and the 1800/W prefactor
// are authored here from the Wood Handbook, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWoodEmc } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

function emc(T, rh) {
  const h = rh / 100;
  const W = 330 + 0.452 * T + 0.00415 * T * T;
  const K = 0.791 + 0.000463 * T - 0.000000844 * T * T;
  const K1 = 6.34 + 0.000775 * T - 0.0000935 * T * T;
  const K2 = 1.09 + 0.0284 * T - 0.0000904 * T * T;
  const Kh = K * h;
  return (1800 / W) * (Kh / (1 - Kh) + (K1 * Kh + 2 * K1 * K2 * Kh * Kh) / (1 + K1 * Kh + K1 * K2 * Kh * Kh));
}

test("70 F, 50% RH -> 9.2% EMC (the Wood Handbook table value)", () => {
  const r = computeWoodEmc({ temperature_F: 70, rh_pct: 50 });
  assert.ok(near(r.emc_pct, emc(70, 50)), "matches the independently authored Hailwood-Horrobin fit");
  assert.ok(near(r.emc_pct, 9.246305907586478));
  assert.ok(Math.abs(r.emc_pct - 9.2) < 0.1, "~9.2%, the published 70F/50% EMC");
});

test("80 F, 80% RH -> 15.7% EMC", () => {
  const r = computeWoodEmc({ temperature_F: 80, rh_pct: 80 });
  assert.ok(near(r.emc_pct, emc(80, 80)));
  assert.ok(near(r.emc_pct, 15.732192424868066));
});

test("EMC rises with RH and (at fixed RH) falls as the air warms", () => {
  const dry = computeWoodEmc({ temperature_F: 70, rh_pct: 30 });
  const damp = computeWoodEmc({ temperature_F: 70, rh_pct: 80 });
  assert.ok(damp.emc_pct > dry.emc_pct, "higher RH -> higher EMC");
  const cool = computeWoodEmc({ temperature_F: 50, rh_pct: 50 });
  const warm = computeWoodEmc({ temperature_F: 110, rh_pct: 50 });
  assert.ok(warm.emc_pct < cool.emc_pct, "warmer air -> lower EMC at the same RH");
});

test("Guards: temperature outside 30-212 F and RH outside 0-100%", () => {
  assert.ok(computeWoodEmc({ temperature_F: 20, rh_pct: 50 }).error, "below 30 F refused");
  assert.ok(computeWoodEmc({ temperature_F: 250, rh_pct: 50 }).error, "above 212 F refused");
  assert.ok(computeWoodEmc({ temperature_F: 70, rh_pct: 150 }).error, "RH over 100 refused");
});
