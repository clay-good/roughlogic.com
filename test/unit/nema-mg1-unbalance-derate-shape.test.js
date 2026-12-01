// NEMA MG-1 voltage-unbalance motor derate curve: shape + anchor hold.
//
// _MG1_DERATE (calc-powerquality.js) is the NEMA MG-1 motor derating factor vs
// percent voltage unbalance. The mutation screen (docs/table-mutation-screen.md)
// found 4 of its 12 numbers held by no test. The interior factors are read off
// the MG-1 curve (a figure), so they vary slightly by edition/source and are NOT
// value-pinned here; this test holds the relationships the curve must satisfy,
// which catch a sign- or ordering-breaking transcription error (a derate that
// rose with unbalance, or exceeded 1.0, would under-protect the motor):
//   - a perfectly balanced supply derates to exactly 1.00;
//   - the factor stays in (0, 1] and never rises as unbalance grows;
//   - above 5% unbalance MG-1 says do not operate (no derate offered).
//
// The table is internal, so the curve is exercised through the public
// computeMotorUnbalanceDerate, driven by three line voltages.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorUnbalanceDerate } from "../../calc-powerquality.js";

// One leg pulled above the other two by `dev` volts gives a rising unbalance.
const derateFor = (dev) => computeMotorUnbalanceDerate({ v_ab: 460, v_bc: 460, v_ca: 460 + dev });

test("NEMA MG-1: a balanced supply derates to exactly 1.00", () => {
  const r = computeMotorUnbalanceDerate({ v_ab: 460, v_bc: 460, v_ca: 460 });
  assert.equal(r.unbalance_pct, 0);
  assert.equal(r.derate_factor, 1);
});

test("NEMA MG-1: the derate factor never rises as unbalance grows, and stays in (0, 1]", () => {
  let prev = Infinity;
  let prevUnb = -1;
  for (const dev of [0, 4, 8, 14, 20, 30]) {
    const r = derateFor(dev);
    assert.ok(r.unbalance_pct > prevUnb, `dev ${dev} V did not raise the unbalance`);
    assert.ok(r.derate_factor > 0 && r.derate_factor <= 1, `dev ${dev} V: derate ${r.derate_factor} outside (0, 1]`);
    assert.ok(r.derate_factor <= prev + 1e-12, `dev ${dev} V: derate ${r.derate_factor} rose above the lower unbalance (${prev})`);
    prev = r.derate_factor;
    prevUnb = r.unbalance_pct;
  }
});

test("NEMA MG-1: above 5% unbalance the motor should not be operated (no derate)", () => {
  const r = derateFor(60); // ~8% unbalance
  assert.ok(r.unbalance_pct > 5, `expected >5% unbalance, got ${r.unbalance_pct}`);
  assert.equal(r.do_not_operate, true);
  assert.equal(r.derate_factor, null);
});
