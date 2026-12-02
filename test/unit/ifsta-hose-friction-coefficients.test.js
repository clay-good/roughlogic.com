// IFSTA fireground friction-loss coefficients: value hold (calc-fire.js).
//
// HOSE_FRICTION_COEFFICIENTS maps hose diameter to the coefficient C in the
// fireground friction-loss formula FL = C * (Q/100)^2 * (L/100) (Q in gpm, L in
// ft). The mutation screen (docs/table-mutation-screen.md) found 3 of 6 numbers
// held by no test. A wrong C mis-states the pump discharge pressure: too low
// starves the nozzle, too high can burst the line or hurt the firefighter.
//
// The expected coefficients are authored from the IFSTA Pumping Apparatus
// Driver/Operator default coefficient set (widely published for fireground
// hydraulics), not copied from the code. The 3-inch value is the 3-inch-coupling
// figure 0.677 (the 2.5-inch-coupling variant is 0.8). The table is internal, so
// each coefficient is driven through computeFireFriction, which returns it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFireFriction } from "../../calc-fire.js";

// IFSTA default coefficients (FL = C * (Q/100)^2 * (L/100)).
const IFSTA_C = {
  "1.5_in": 24,
  "1.75_in": 15.5,
  "2.5_in": 2,
  "3_in": 0.677, // 3-inch hose with 3-inch couplings
  "4_in": 0.2,
  "5_in": 0.08,
};

const coeff = (hose_diameter) =>
  computeFireFriction({ hose_diameter, gpm: 250, length_ft: 100 }).coefficient;

test("IFSTA: fireground friction-loss coefficients match the standard", () => {
  for (const [dia, c] of Object.entries(IFSTA_C)) assert.equal(coeff(dia), c, dia);
});

test("IFSTA: a larger-diameter hose has a strictly smaller coefficient", () => {
  // Across the ladder, friction loss falls as the line gets bigger.
  const order = ["1.5_in", "1.75_in", "2.5_in", "3_in", "4_in", "5_in"];
  for (let i = 1; i < order.length; i++) {
    assert.ok(coeff(order[i]) < coeff(order[i - 1]), `${order[i]} < ${order[i - 1]}`);
    assert.ok(coeff(order[i]) > 0, `${order[i]} positive`);
  }
});

test("IFSTA: the coefficient drives the published FL = C*(Q/100)^2*(L/100) formula", () => {
  // 2.5-in, 250 gpm, 200 ft: 2 * (2.5)^2 * 2 = 25 psi (the module's own example).
  const r = computeFireFriction({ hose_diameter: "2.5_in", gpm: 250, length_ft: 200 });
  assert.equal(r.coefficient, 2);
  assert.ok(Math.abs(r.friction_loss_psi - 25) < 1e-9, `FL ${r.friction_loss_psi} != 25`);
});
