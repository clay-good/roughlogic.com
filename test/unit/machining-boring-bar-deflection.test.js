// Boring-bar tip deflection: value-pin (calc-machining.js).
//
// computeBoringBarDeflection is the static cantilever tip deflection of a round
// bar under a tip point load: delta = F*L^3/(3*E*I) with I = pi*d^4/64, plus the
// length-to-diameter ratio L/d for chatter risk. Only the generic bounds sweeps
// drove it; no test pinned the values. They are the cantilever formulas, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoringBarDeflection } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { d_in: 0.75, l_in: 6, f_lb: 100, e_psi: 30e6 };

test("I = pi*d^4/64 and delta = F*L^3/(3*E*I)", () => {
  const r = computeBoringBarDeflection(base);
  assert.ok(near(r.i_in4, (Math.PI * Math.pow(0.75, 4)) / 64), "I = pi d^4/64");
  assert.ok(Math.abs(r.i_in4 - 0.015532) < 1e-4, `~0.01553 in^4, got ${r.i_in4}`);
  assert.ok(near(r.delta_in, (100 * Math.pow(6, 3)) / (3 * 30e6 * r.i_in4)), "delta = F L^3/(3 E I)");
  assert.ok(Math.abs(r.delta_in - 0.015454) < 1e-5, `~0.01545 in, got ${r.delta_in}`);
});

test("L/d sets the chatter verdict band", () => {
  assert.ok(near(computeBoringBarDeflection(base).ld, 8), "6 / 0.75 = 8");
  assert.ok(/<= 4|stable/i.test(computeBoringBarDeflection({ ...base, d_in: 1.5 }).verdict), "L/d = 4 stable");
  assert.ok(/4-8|carbide|damped/i.test(computeBoringBarDeflection(base).verdict), "L/d = 8 damped territory");
  assert.ok(/> 8|chatter/i.test(computeBoringBarDeflection({ ...base, l_in: 9 }).verdict), "L/d = 12 chatter-prone");
});

test("Deflection follows the L^3 law and the d^4 stiffness", () => {
  const b = computeBoringBarDeflection(base);
  assert.ok(near(computeBoringBarDeflection({ ...base, l_in: 12 }).delta_in, 8 * b.delta_in), "2x overhang -> 8x deflection");
  assert.ok(near(computeBoringBarDeflection({ ...base, d_in: 1.5 }).delta_in, b.delta_in / 16), "2x diameter -> 1/16 deflection");
  assert.ok(near(computeBoringBarDeflection({ ...base, f_lb: 200 }).delta_in, 2 * b.delta_in), "2x force -> 2x deflection");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeBoringBarDeflection({ ...base, d_in: 0 }).error, "d <= 0");
  assert.ok(computeBoringBarDeflection({ ...base, l_in: 0 }).error, "L <= 0");
  assert.ok(computeBoringBarDeflection({ ...base, f_lb: 0 }).error, "F <= 0");
  assert.ok(computeBoringBarDeflection({ ...base, e_psi: 0 }).error, "E <= 0");
});
