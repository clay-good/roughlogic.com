// EN 1011-1 arc-welding thermal efficiency (k-factor): value-pin + heat-input
// link (calc-construction.js).
//
// WELD_ETA_BY_PROCESS is the process thermal efficiency computeWeldHeatInput
// applies to the arc energy to get the EN 1011-1 heat input. The mutation screen
// (docs/table-mutation-screen.md) found it held by no test. A wrong k-factor
// mis-states the heat input that governs a weld's cooling rate, so each value is
// pinned to the EN 1011-1 / ISO TR 18491 k-factors -- authored from the standard,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { WELD_ETA_BY_PROCESS, computeWeldHeatInput } from "../../calc-construction.js";

// EN 1011-1 (and ISO/TR 18491) thermal efficiency k by process.
const K = { SAW: 1.0, SMAW: 0.8, GMAW: 0.8, FCAW: 0.8, GTAW: 0.6 };

test("EN 1011-1: the thermal efficiency k matches the standard for every process", () => {
  for (const [process, k] of Object.entries(K)) {
    assert.equal(WELD_ETA_BY_PROCESS[process], k, `${process} k-factor`);
  }
});

test("EN 1011-1: SAW is fully efficient (1.0) and GTAW is the lowest (0.6)", () => {
  assert.equal(WELD_ETA_BY_PROCESS.SAW, 1.0);
  assert.equal(WELD_ETA_BY_PROCESS.GTAW, 0.6);
  for (const p of ["SMAW", "GMAW", "FCAW", "GTAW"]) {
    assert.ok(WELD_ETA_BY_PROCESS[p] <= WELD_ETA_BY_PROCESS.SAW, `${p} <= SAW`);
    assert.ok(WELD_ETA_BY_PROCESS.GTAW <= WELD_ETA_BY_PROCESS[p], `GTAW <= ${p}`);
  }
});

test("EN 1011-1: computeWeldHeatInput takes the process k when no efficiency is entered", () => {
  // arc energy = 60 * V * I / TS = 60 * 25 * 200 / 10 = 30,000 J/in = 30 kJ/in.
  for (const [process, k] of Object.entries(K)) {
    const r = computeWeldHeatInput({ process, voltage_V: 25, current_A: 200, travel_in_min: 10 });
    assert.ok(!r.error, `${process}: ${r.error || "ok"}`);
    assert.equal(r.efficiency_used, k, `${process}: efficiency_used`);
    assert.ok(Math.abs(r.arc_energy_kj_in - 30) < 1e-9, `${process}: arc energy 30 kJ/in`);
    assert.ok(Math.abs(r.heat_input_kj_in - 30 * k) < 1e-9, `${process}: heat input = arc energy * k`);
  }
});

test("EN 1011-1: an explicitly entered efficiency overrides the process k", () => {
  const r = computeWeldHeatInput({ process: "SAW", voltage_V: 25, current_A: 200, travel_in_min: 10, efficiency: 0.7 });
  assert.equal(r.efficiency_used, 0.7, "entered efficiency wins over the SAW 1.0 k");
  assert.ok(Math.abs(r.heat_input_kj_in - 30 * 0.7) < 1e-9);
});

test("EN 1011-1: an unknown process with no efficiency, and an out-of-range efficiency, are refused", () => {
  assert.ok(computeWeldHeatInput({ process: "LASER", voltage_V: 25, current_A: 200, travel_in_min: 10 }).error);
  assert.ok(computeWeldHeatInput({ process: "SAW", voltage_V: 25, current_A: 200, travel_in_min: 10, efficiency: 1.5 }).error);
});
