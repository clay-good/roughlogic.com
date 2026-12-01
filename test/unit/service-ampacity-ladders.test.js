// Standard service-size ladders: completeness (calc-electrical.js).
//
// Two dwelling service-load tools round a calculated load up to a standard
// service ampere rating: computeServiceLoad (STANDARD_SERVICE_AMPACITIES) and
// computeServiceLoadStandard (STD_SERVICE_AMPACITIES). A mutation screen
// (docs/table-mutation-screen.md) found most rungs held by no test (3/10 and
// 6/8 survivors). Every rung is a standard ampere rating in NEC 240.6(A); a
// typo would recommend a non-standard service size.
//
// Each rung is driven by zeroing the circuit counts and all loads except a
// single fixed-appliance load A x 240 V, so required_A == A exactly. Values
// authored here from NEC 240.6(A), not copied from the code.
//
// Noted: computeServiceLoad floors the walk at 100 A (NEC 230.79(C) one-family
// minimum), so its 60 A list entry is never returned and cannot be held here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeServiceLoad, computeServiceLoadStandard } from "../../calc-electrical.js";

// computeServiceLoad: required_A = fixed_appliances_W / 240 when counts/loads
// are zeroed. next_standard_A = first rating >= max(100, required_A).
const serviceLoadFor = (reqA) => computeServiceLoad({
  area_ft2: 0, small_appliance_circuits: 0, laundry_circuits: 0,
  fixed_appliances_W: reqA * 240, range_W: 0, dryer_W: 0, hvac_cooling_W: 0, hvac_heating_W: 0,
}).next_standard_A;

// computeServiceLoadStandard: required_A = fixed_appliances_W / service_voltage.
const serviceLoadStdFor = (reqA) => computeServiceLoadStandard({
  area_ft2: 0, small_appliance_circuits: 0, laundry_circuit: 0,
  fixed_appliances_W: reqA * 240, fixed_appliance_count: 1, range_W: 0, dryer_W: 0,
  largest_motor_W: 0, hvac_cooling_W: 0, hvac_heating_W: 0, service_voltage: 240,
}).recommended_A;

// Reachable rungs, authored from NEC 240.6(A) standard ratings.
const STANDARD = [100, 125, 150, 175, 200, 225, 250, 300, 400]; // 60 A floor-masked
const STD = [100, 125, 150, 175, 200, 225, 300, 400];

function checkLadder(driver, ladder, label) {
  ladder.forEach((rung, i) => {
    const prev = i > 0 ? ladder[i - 1] : 0;
    const midBelow = prev + (rung - prev) / 2; // rounds up to this rung (>=100 floor holds at the bottom)
    assert.equal(driver(midBelow), rung, `${label} mid-gap below ${rung} A`);
    if (i + 1 < ladder.length) {
      const next = ladder[i + 1];
      assert.equal(driver(rung + (next - rung) / 2), next, `${label} just above ${rung} A -> ${next}`);
    }
  });
}

test("NEC 240.6(A) service sizes: computeServiceLoad pins STANDARD_SERVICE_AMPACITIES", () => {
  checkLadder(serviceLoadFor, STANDARD, "standard");
});

test("NEC 240.6(A) service sizes: computeServiceLoadStandard pins STD_SERVICE_AMPACITIES", () => {
  checkLadder(serviceLoadStdFor, STD, "std");
});
