// Machining constants: Euler column K factors and thread half-angles.
//
// COLUMN_END_K (theoretical effective-length factors) and
// SCREW_THREAD_HALF_ANGLE (thread flank geometry) back the column-buckling and
// power-screw tools. A mutation screen (docs/table-mutation-screen.md) found
// their values held by no test. A wrong K mis-rates a column's buckling load;
// a wrong half-angle mis-computes screw torque.
//
// Values authored here from the standards -- the theoretical Euler
// effective-length factors and the defined thread included angles -- not copied
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEulerJohnsonColumn, computePowerScrewTorque } from "../../calc-machining.js";

// Theoretical Euler effective-length factor K by end condition.
const COLUMN_K = {
  "pinned-pinned": 1.0,
  "fixed-free": 2.0,
  "fixed-fixed": 0.5,
  "fixed-pinned": 0.7, // theoretical 1/sqrt(2) ~ 0.7, tabulated as 0.7
};

test("Euler theory: computeEulerJohnsonColumn pins every end-condition K factor", () => {
  for (const [end_condition, k] of Object.entries(COLUMN_K)) {
    const r = computeEulerJohnsonColumn({ modulus_psi: 30e6, yield_strength_psi: 50000, moment_of_inertia_in4: 1, area_in2: 1, length_in: 10, end_condition });
    assert.ok(!r.error, `${end_condition}: ${r.error || "ok"}`);
    assert.equal(r.effective_length_factor, k, `${end_condition} K`);
  }
});

// Thread half-angle = half the included flank angle: square 0, Acme 29 -> 14.5,
// Unified/metric 60 -> 30 degrees.
const HALF_ANGLE = { square: 0, acme: 14.5, unified: 30 };

test("Thread geometry: computePowerScrewTorque pins every thread half-angle", () => {
  for (const [thread_form, half] of Object.entries(HALF_ANGLE)) {
    const r = computePowerScrewTorque({ axial_load_lbf: 1000, mean_diameter_in: 1, lead_in: 0.2, collar_diameter_in: 1.5, thread_form });
    assert.ok(!r.error, `${thread_form}: ${r.error || "ok"}`);
    assert.equal(r.thread_half_angle_deg, half, `${thread_form} half-angle`);
  }
});
