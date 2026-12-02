// EPA SWTR baffling factors (relief-water copy): value hold (calc-reliefwater.js).
//
// _BAFFLING maps a disinfection-contactor baffling condition to its T10/T factor,
// used to find the effective contact time for CT disinfection. The mutation
// screen (docs/table-mutation-screen.md) found 3 of its 5 numbers held by no
// test. This is a separate copy from the calc-water _BAFFLING, so it can drift on
// its own; too high a factor over-states the contact time and under-doses.
//
// The expected factors are authored from the EPA Surface Water Treatment Rule
// Guidance Manual (unbaffled 0.1, poor 0.3, average 0.5, superior 0.7, perfect
// 1.0), not copied from the code. The table is internal, so each is driven
// through computeContactTimeBaffling, which returns baffling_factor.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeContactTimeBaffling } from "../../calc-reliefwater.js";

const SWTR = { unbaffled: 0.1, poor: 0.3, average: 0.5, superior: 0.7, perfect: 1.0 };

const factorOf = (baffling_condition) =>
  computeContactTimeBaffling({ vessel_shape: "volume", volume_gal: 10000, peak_flow_gpm: 100, baffling_condition, residual_mg_l: 1 }).baffling_factor;

test("EPA SWTR: each baffling condition maps to the standard T10/T factor", () => {
  for (const [cond, f] of Object.entries(SWTR)) {
    assert.equal(factorOf(cond), f, cond);
  }
});

test("EPA SWTR: the factor rises with baffling quality, in (0, 1]", () => {
  const order = ["unbaffled", "poor", "average", "superior", "perfect"];
  let prev = 0;
  for (const cond of order) {
    const f = factorOf(cond);
    assert.ok(f > prev && f <= 1, `${cond}: factor ${f} not rising within (0, 1]`);
    prev = f;
  }
  assert.equal(factorOf("perfect"), 1.0, "perfect (plug flow) is 1.0");
});
