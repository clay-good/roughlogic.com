// Master-stream nozzle constants: standard-pressure value-pin + reach/reaction
// shape (calc-fire.js).
//
// MASTER_STREAM_TYPES carries each master-stream nozzle's standard operating
// pressure and a typical base reach. The mutation screen (docs/table-mutation-
// screen.md) found most of these numbers held by no test. The operating pressures
// are the crisp standard (IFSTA: smooth bore 80 psi, fog 100 psi) and are
// value-pinned; the base reaches are typical field values, so they are held by the
// one publisher-verified anchor (a 1-3/4 in smooth bore at 80 psi reaches 90 ft)
// and the required shape (reach scales as sqrt(P / P_typical); a smooth bore
// throws farther than a fog nozzle). computeMasterStreamReach also returns the
// IFSTA smooth-bore reaction NR = 1.57 * d^2 * NP, pinned for both bores.

import { test } from "node:test";
import assert from "node:assert/strict";

import { MASTER_STREAM_TYPES, computeMasterStreamReach } from "../../calc-fire.js";

test("master stream: the standard operating pressures are 80 psi (smooth bore) and 100 psi (fog)", () => {
  assert.equal(MASTER_STREAM_TYPES.smooth_bore_1_75.typical_pressure_psi, 80);
  assert.equal(MASTER_STREAM_TYPES.smooth_bore_2.typical_pressure_psi, 80);
  assert.equal(MASTER_STREAM_TYPES.fog_master.typical_pressure_psi, 100);
});

test("master stream: the IFSTA-verified anchor -- a 1-3/4 in smooth bore at 80 psi reaches 90 ft", () => {
  const r = computeMasterStreamReach({ nozzle_type: "smooth_bore_1_75", nozzle_pressure_psi: 80 });
  assert.ok(Math.abs(r.typical_reach_ft - 90) < 1e-9, `reach ${r.typical_reach_ft} ft`);
});

test("master stream: at the standard pressure the reach is the base reach; it scales as sqrt(P / P_typical)", () => {
  for (const [type, t] of Object.entries(MASTER_STREAM_TYPES)) {
    const atTyp = computeMasterStreamReach({ nozzle_type: type, nozzle_pressure_psi: t.typical_pressure_psi });
    assert.ok(Math.abs(atTyp.typical_reach_ft - t.base_reach_ft) < 1e-9, `${type}: reach at P_typical is the base reach`);
    const doubleP = computeMasterStreamReach({ nozzle_type: type, nozzle_pressure_psi: 2 * t.typical_pressure_psi });
    assert.ok(Math.abs(doubleP.typical_reach_ft - t.base_reach_ft * Math.SQRT2) < 1e-6, `${type}: reach at 2x P is base * sqrt(2)`);
  }
});

test("master stream: a higher nozzle pressure always throws farther", () => {
  let prev = -Infinity;
  for (const p of [20, 40, 60, 80, 120, 160]) {
    const reach = computeMasterStreamReach({ nozzle_type: "smooth_bore_2", nozzle_pressure_psi: p }).typical_reach_ft;
    assert.ok(reach > prev, `${p} psi: reach ${reach} not above the lower pressure`);
    prev = reach;
  }
});

test("master stream: the smooth-bore reaction is the IFSTA NR = 1.57 * d^2 * NP", () => {
  const r175 = computeMasterStreamReach({ nozzle_type: "smooth_bore_1_75", nozzle_pressure_psi: 80 });
  assert.ok(Math.abs(r175.reaction_lb - 1.57 * 1.75 ** 2 * 80) < 1e-9, `1.75 in reaction ${r175.reaction_lb} lb`);
  const r2 = computeMasterStreamReach({ nozzle_type: "smooth_bore_2", nozzle_pressure_psi: 100 });
  assert.ok(Math.abs(r2.reaction_lb - 1.57 * 2 ** 2 * 100) < 1e-9, `2 in reaction ${r2.reaction_lb} lb`);
});

test("master stream: an unknown nozzle, a negative pressure and an over-200 psi pressure are refused", () => {
  assert.ok(computeMasterStreamReach({ nozzle_type: "deck_gun_9000", nozzle_pressure_psi: 80 }).error, "unknown nozzle");
  assert.ok(computeMasterStreamReach({ nozzle_type: "fog_master", nozzle_pressure_psi: -1 }).error, "negative pressure");
  assert.ok(computeMasterStreamReach({ nozzle_type: "fog_master", nozzle_pressure_psi: 201 }).error, "over 200 psi");
});
