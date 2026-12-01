// Motor branch-protection multipliers and NEMA derating (calc-electrical.js).
//
// _MOTOR_OCPD_MULT (NEC Table 430.52(C)(1) maximum device percentages) and
// NEMA_HP_DERATE_TABLE (NEMA MG-1 voltage-unbalance derating curve) back the
// motor-protection and voltage-imbalance tools. A mutation screen
// (docs/table-mutation-screen.md) found their values held by no test. A wrong
// multiplier over-sizes a motor's branch protection; a wrong derate overstates
// a motor's capacity on unbalanced voltage.
//
// Values authored here from NEC Table 430.52(C)(1) and the NEMA MG-1 derating
// curve, not copied from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorBranchProtection, computeVoltageImbalance } from "../../calc-electrical.js";

// NEC Table 430.52(C)(1): max device rating as a multiple of FLC (squirrel-cage).
const OCPD_MULT = {
  "inverse-time breaker": 2.5,
  "dual-element/time-delay fuse": 1.75,
  "nontime-delay fuse": 3.0,
  "instantaneous-trip breaker": 8.0,
};

test("NEC 430.52(C)(1): computeMotorBranchProtection pins every device multiplier", () => {
  for (const [device_type, mult] of Object.entries(OCPD_MULT)) {
    const r = computeMotorBranchProtection({ flc_a: 10, device_type });
    assert.ok(!r.error, `${device_type}: ${r.error || "ok"}`);
    assert.equal(r.multiplier, mult, `${device_type} multiplier`);
  }
});

// NEMA MG-1 voltage-unbalance derating: imbalance % -> HP derate %.
const DERATE = { 1: 2, 2: 5, 3: 12, 4: 18, 5: 25 };

test("NEMA MG-1: computeVoltageImbalance pins the derating curve at each point", () => {
  for (const [imb, derate] of Object.entries(DERATE)) {
    const k = Number(imb);
    // [100+k, 100, 100-k] gives an average of 100 and a max deviation of k -> k% imbalance.
    const r = computeVoltageImbalance({ V_a: 100 + k, V_b: 100, V_c: 100 - k });
    assert.ok(!r.error, `${imb}%: ${r.error || "ok"}`);
    assert.ok(Math.abs(r.imbalance_percent - k) < 1e-9, `${imb}% imbalance input`);
    assert.equal(r.nema_hp_derate_pct, derate, `${imb}% derate`);
  }
});
