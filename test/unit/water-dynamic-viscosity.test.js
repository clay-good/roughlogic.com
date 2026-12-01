// Water dynamic-viscosity table: value + shape hold (calc-treatment.js).
//
// _WATER_VISCOSITY_PAS gives the dynamic viscosity of water (Pa.s) from 0 to
// 40 C, used to compute the flocculation G-value G = sqrt(P / (mu V)). The
// mutation screen (docs/table-mutation-screen.md) found 9 of its 18 numbers held
// by no test. Viscosity drives G directly, so a wrong value mis-sizes the mixer.
//
// The expected viscosities are the standard engineering/CRC water values,
// authored here from that table, not copied from the code: 20 C = 1.002 mPa.s
// and 25 C = 0.890 mPa.s are the universally published anchors. The table is
// internal, so each breakpoint is driven through the public
// computeFlocculationGValue, which returns mu for the given temperature.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlocculationGValue } from "../../calc-treatment.js";

// [temperature C, dynamic viscosity Pa.s], from the standard water table.
const WATER_VISCOSITY = [
  [0, 0.001792], [5, 0.001519], [10, 0.001307], [15, 0.001138], [20, 0.001002],
  [25, 0.00089], [30, 0.000798], [35, 0.000719], [40, 0.000653],
];

const muAt = (water_temp_c) =>
  computeFlocculationGValue({ power_input_w: 100, basin_volume_m3: 10, water_temp_c, detention_time_s: 60 }).mu;

test("water dynamic viscosity matches the standard table at every temperature", () => {
  for (const [c, mu] of WATER_VISCOSITY) {
    assert.equal(muAt(c), mu, `${c} C`);
  }
});

test("water viscosity: the 20 C and 25 C anchors are the published values", () => {
  assert.equal(muAt(20), 0.001002, "20 C = 1.002 mPa.s");
  assert.equal(muAt(25), 0.00089, "25 C = 0.890 mPa.s");
});

test("water viscosity falls monotonically as the water warms", () => {
  let prev = Infinity;
  for (const [c] of WATER_VISCOSITY) {
    const mu = muAt(c);
    assert.ok(mu > 0, `${c} C: viscosity ${mu} not positive`);
    assert.ok(mu < prev, `${c} C: viscosity ${mu} did not fall below the cooler point (${prev})`);
    prev = mu;
  }
});
