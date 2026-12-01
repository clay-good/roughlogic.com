// EV-charger standard breaker ladder (calc-solar.js).
//
// _EV_BREAKER_SIZES is the NEC 240.6(A) standard inverse-time breaker ladder
// (15-200 A) that computeEvChargerLoad rounds the continuous circuit up to. A
// mutation screen (docs/table-mutation-screen.md) found most of its values held
// by no test. Rounding to a wrong breaker size mis-protects the EV circuit.
//
// Sizes authored here from NEC 240.6(A). Each is driven by a charger current
// whose 125% continuous value (NEC 625.41) lands mid-gap below the rung, so the
// ladder rounds up to it. charger_amps = continuous / 1.25.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEvChargerLoad } from "../../calc-solar.js";

// NEC 240.6(A) standard breaker ratings, 15-200 A.
const SIZES = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200];

const breakerFor = (continuousA) =>
  computeEvChargerLoad({ charger_amps: continuousA / 1.25, main_breaker_a: 400 }).recommended_breaker_a;

test("NEC 240.6(A): computeEvChargerLoad rounds up to every EV breaker size", () => {
  SIZES.forEach((size, i) => {
    const prev = i > 0 ? SIZES[i - 1] : 0;
    const midBelow = prev + (size - prev) / 2; // continuous circuit mid-gap below this rung
    assert.equal(breakerFor(midBelow), size, `mid-gap below ${size} A`);
    assert.equal(breakerFor(size), size, `at ${size} A`);
    if (i + 1 < SIZES.length) {
      assert.equal(breakerFor(size + 0.5), SIZES[i + 1], `just above ${size} A -> ${SIZES[i + 1]}`);
    }
  });
});
