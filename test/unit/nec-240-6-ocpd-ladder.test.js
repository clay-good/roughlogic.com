// NEC 240.6(A) standard overcurrent-device ratings: full-ladder completeness.
//
// Nine internal tables across eight modules each carry a private copy of the
// NEC 240.6(A) standard ampere ratings and use it to size an overcurrent
// device. The existing bounds tests pin one or two rungs of each; a mutation
// screen (docs/table-mutation-screen.md) showed that 20-37 of the 37 rungs in
// most copies are held by NO test, so a transcription error in a high rung --
// or drift between the copies -- ships silently. An undersized or oversized
// standard rating is a safety defect.
//
// This test drives every rung of every copy through that copy's PUBLIC compute
// function and compares the chosen rating against a canonical list authored
// here directly from NEC 240.6(A), not copied from the code. Writing the
// expectation from the standard is the whole point: a test that echoed the
// code's own numbers would verify nothing (docs/table-mutation-screen.md).
//
// NEC 240.6(A), 2023: "The standard ampere ratings for fuses and inverse time
// circuit breakers shall be considered 15, 20, 25, 30, 35, 40, 45, 50, 60, 70,
// 80, 90, 100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600,
// 700, 800, 1000, 1200, 1600, 2000, 2500, 3000, 4000, 5000, and 6000 amperes.
// Additional standard ampere ratings for fuses shall be 1, 3, 6, 10, and 601."

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBreakerSize, computeMotorBranchProtection } from "../../calc-electrical.js";
import { computeMultiMotorFeeder } from "../../calc-motor.js";
import { computeContinuousLoadOcpd } from "../../calc-feeder.js";
import { computeWelderArcCircuitConductor, computeBatteryInverterDcConductor } from "../../calc-electricalfield.js";
import { computePvStringFusing } from "../../calc-solar.js";
import { computeTransformerConductorProtection } from "../../calc-feeder.js";
import { computeHvacEquipmentCircuit } from "../../calc-hvacservice.js";

// --- Canonical ratings, authored from NEC 240.6(A) (see header) ---
const NEC_240_6_BREAKER = [
  15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200,
  225, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1200, 1600, 2000,
  2500, 3000, 4000, 5000, 6000,
];
const NEC_240_6_FUSE_EXTRA = [1, 3, 6, 10, 601];
const NEC_240_6_FUSE = [...NEC_240_6_BREAKER, ...NEC_240_6_FUSE_EXTRA].sort((a, b) => a - b);
// Solar PV series fusing (690.9) carries the fuse extras 1/3/6/10 but, as a
// module-level design aid, truncates the breaker ladder at 200 A.
const NEC_690_9_PV = [...NEC_240_6_FUSE.filter((s) => s <= 200)];
// The HVAC equipment-circuit tile (NEC 440.22) rounds the MOCP DOWN to a
// standard breaker size and, as a packaged-unit aid, truncates the ladder at
// 1200 A (the largest practical hermetic-compressor branch device).
const NEC_440_22_HVAC = [...NEC_240_6_BREAKER.filter((s) => s <= 1200)];

// Expected rung for a required current, computed from the canonical list.
const roundUp = (list, required) => list.find((s) => s >= required - 1e-9 * Math.abs(required));
const roundDown = (list, required) => {
  let best = null;
  for (const s of list) if (s <= required + 1e-9 * Math.abs(required)) best = Math.max(best ?? -Infinity, s);
  return best;
};

// For each rung, an input current that lands mid-gap below it (so the rung is
// the unique round-up answer) and the rung value itself (the boundary).
function midGapBelow(list, i) {
  const prev = i > 0 ? list[i - 1] : 0;
  return prev + (list[i] - prev) / 2;
}
function midGapAbove(list, i) {
  const next = i + 1 < list.length ? list[i + 1] : list[i] + 1000;
  return list[i] + (next - list[i]) / 2;
}

// --- calc-electrical _STD_OCPD_240_6 via computeBreakerSize (round up) ---
test("NEC 240.6(A): computeBreakerSize pins every breaker rung", () => {
  NEC_240_6_BREAKER.forEach((rung, i) => {
    const mid = midGapBelow(NEC_240_6_BREAKER, i);
    assert.equal(computeBreakerSize({ load_A: mid, continuous: false }).next_standard_A, rung, `mid-gap below ${rung} A`);
    assert.equal(computeBreakerSize({ load_A: rung, continuous: false }).next_standard_A, rung, `at ${rung} A`);
  });
});

// --- calc-electrical _STD_FUSE_240_6 via computeMotorBranchProtection (fuse, round up) ---
test("NEC 240.6(A): computeMotorBranchProtection pins the full fuse ladder incl. 1/3/6/10/601", () => {
  NEC_240_6_FUSE.forEach((rung, i) => {
    const mid = midGapBelow(NEC_240_6_FUSE, i);
    const r = computeMotorBranchProtection({ flc_a: mid / 3.0, device_type: "nontime-delay fuse" });
    assert.equal(r.max_ocpd_std_a, rung, `fuse rung ${rung} A`);
  });
  // The breaker ladder must NOT carry the fuse-only extras: a tiny load rounds
  // up to 15 A (breaker) but 1 A (fuse).
  assert.equal(computeMotorBranchProtection({ flc_a: 0.1, device_type: "inverse-time breaker" }).max_ocpd_std_a, 15);
  assert.equal(computeMotorBranchProtection({ flc_a: 0.1, device_type: "nontime-delay fuse" }).max_ocpd_std_a, 1);
});

// --- calc-motor _OCPD_STANDARD_SIZES via computeMultiMotorFeeder (round down) ---
test("NEC 240.6(A): computeMultiMotorFeeder pins every rung, rounding down", () => {
  NEC_240_6_BREAKER.forEach((rung, i) => {
    const mid = midGapAbove(NEC_240_6_BREAKER, i); // in [rung, next) -> rounds down to rung
    const r = computeMultiMotorFeeder({ largest_flc_a: 1, sum_other_flc_a: 0, largest_branch_ocpd_a: mid });
    assert.equal(r.standard_feeder_ocpd_a, rung, `mid-gap above ${rung} A`);
    assert.equal(roundDown(NEC_240_6_BREAKER, mid), rung);
    const b = computeMultiMotorFeeder({ largest_flc_a: 1, sum_other_flc_a: 0, largest_branch_ocpd_a: rung });
    assert.equal(b.standard_feeder_ocpd_a, rung, `at ${rung} A`);
  });
});

// --- calc-feeder _CLO_STD_240_6 via computeContinuousLoadOcpd (round up) ---
test("NEC 240.6(A): computeContinuousLoadOcpd pins every rung", () => {
  NEC_240_6_BREAKER.forEach((rung, i) => {
    const mid = midGapBelow(NEC_240_6_BREAKER, i);
    assert.equal(computeContinuousLoadOcpd({ l_cont_A: 0, l_noncont_A: mid }).ocpd_A, rung, `mid-gap below ${rung} A`);
    assert.equal(computeContinuousLoadOcpd({ l_cont_A: 0, l_noncont_A: rung }).ocpd_A, rung, `at ${rung} A`);
  });
});

// --- calc-electricalfield _STD_OCPD_240_6 via computeWelderArcCircuitConductor (round down) ---
test("NEC 240.6(A): computeWelderArcCircuitConductor pins every rung, rounding down", () => {
  NEC_240_6_BREAKER.forEach((rung, i) => {
    const mid = midGapAbove(NEC_240_6_BREAKER, i);
    const r = computeWelderArcCircuitConductor({ primary_current_a: mid / 2.0, duty_pct: 100, welder_type: "transformer" });
    assert.equal(r.ocpd_std_a, rung, `mid-gap above ${rung} A`);
  });
});

// --- calc-electricalfield _V941_STD_OCPD via computeBatteryInverterDcConductor (round up) ---
test("NEC 240.6(A): computeBatteryInverterDcConductor pins every rung", () => {
  NEC_240_6_BREAKER.forEach((rung, i) => {
    const mid = midGapBelow(NEC_240_6_BREAKER, i);
    // eff 100%, 1 V bank -> dc_current = inverter_power_w; A_min = 1.25 * P.
    const P = (mid / 1.25);
    const r = computeBatteryInverterDcConductor({ inverter_power_w: P, battery_voltage_v: 1, efficiency_pct: 100 });
    assert.equal(r.ocpd_a, rung, `mid-gap below ${rung} A`);
  });
});

// --- calc-solar _PV_STD_OCPD_A via computePvStringFusing (round up, 690.9) ---
test("NEC 690.9: computePvStringFusing pins its truncated ladder", () => {
  NEC_690_9_PV.forEach((rung, i) => {
    const mid = midGapBelow(NEC_690_9_PV, i);
    // req_A = 1.5625 * Isc -> Isc = req_A / 1.5625.
    const r = computePvStringFusing({ Isc_A: mid / 1.5625, max_fuse_A: 100000, n_strings: 1 });
    assert.equal(r.fuse_A, rung, `PV fuse rung ${rung} A`);
  });
});

// --- calc-feeder _V26_STD_OCPD via computeTransformerConductorProtection (round up) ---
test("NEC 240.6(A): computeTransformerConductorProtection pins every breaker rung", () => {
  NEC_240_6_BREAKER.forEach((rung, i) => {
    const prev = i > 0 ? NEC_240_6_BREAKER[i - 1] : 0;
    // Primary 125% band (Note 1 round-up) needs primary FLA >= 9 A, so the
    // raw current (1.25 * FLA) must be >= 11.25 A; floor the mid-gap probe
    // there for the lowest rung. 1-phase, Vp = 1000 V -> FLA = kVA numerically,
    // raw = 1.25 * kVA.
    const lo = Math.max(prev, 11.25);
    const raw = lo + (rung - lo) / 2;
    const mid = computeTransformerConductorProtection({ kva: raw / 1.25, primary_v: 1000, secondary_v: 240, phase: 1 });
    assert.equal(mid.primary_ocpd_max_A, rung, `mid-gap below ${rung} A`);
    assert.equal(roundUp(NEC_240_6_BREAKER, raw), rung);
    const at = computeTransformerConductorProtection({ kva: rung / 1.25, primary_v: 1000, secondary_v: 240, phase: 1 });
    assert.equal(at.primary_ocpd_max_A, rung, `at ${rung} A`);
  });
});

// --- calc-hvacservice _STD_OCPD_A via computeHvacEquipmentCircuit (round down, 440.22) ---
test("NEC 440.22: computeHvacEquipmentCircuit pins every rung of its 1200 A ladder, rounding down", () => {
  NEC_440_22_HVAC.forEach((rung, i) => {
    const mid = midGapAbove(NEC_440_22_HVAC, i); // in [rung, next) -> rounds down to rung
    // MOCP = roundDown(1.75 * largest RLA); fan and other loads zero.
    const r = computeHvacEquipmentCircuit({ compressor_rla_A: mid / 1.75, fan_fla_A: 0, other_load_A: 0 });
    assert.equal(r.mocp_A, rung, `mid-gap above ${rung} A`);
    assert.equal(roundDown(NEC_440_22_HVAC, mid), rung);
    const at = computeHvacEquipmentCircuit({ compressor_rla_A: rung / 1.75, fan_fla_A: 0, other_load_A: 0 });
    assert.equal(at.mocp_A, rung, `at ${rung} A`);
  });
});
