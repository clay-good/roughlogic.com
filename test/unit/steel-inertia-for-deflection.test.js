// Required moment of inertia for a deflection limit: value-pin (calc-steel.js).
//
// computeSteelInertiaForDeflection: I = 5 w L^4 / (384 E delta_allow), the inverse of the uniform-load
//   midspan deflection; span_over_defl = L/delta. Only the generic sweeps drove it. The relation is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelInertiaForDeflection as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1.0 kip/ft, 30 ft, L/360 (1.0 in) limit -> required I 628.4 in^4, span/defl 360", () => {
  const r = compute({ w_kip_ft: 1.0, span_ft: 30, allow_defl_in: 1.0, e_ksi: 29000 });
  const L = 30 * 12;
  assert.ok(near(r.required_moi_in4, 5 * (1.0 / 12) * Math.pow(L, 4) / (384 * 29000 * 1.0)), "5 w L^4 / (384 E delta)");
  assert.ok(near(r.span_over_defl, L / 1.0), "L/delta = 360");
  assert.ok(near(r.required_moi_in4, 628.45, 0.01), "pinned decimal");
});

test("Halving the allowable deflection doubles the required inertia", () => {
  const loose = compute({ w_kip_ft: 1.0, span_ft: 30, allow_defl_in: 1.0 }).required_moi_in4;
  const tight = compute({ w_kip_ft: 1.0, span_ft: 30, allow_defl_in: 0.5 }).required_moi_in4;
  assert.ok(near(tight, 2 * loose), "I scales inversely with delta");
});

test("It is the inverse of the camber tile's deflection (round-trip)", () => {
  // With I = required, the uniform-load deflection equals the allowable.
  const r = compute({ w_kip_ft: 1.0, span_ft: 30, allow_defl_in: 1.0 });
  const L = 30 * 12;
  const defl = 5 * (1.0 / 12) * Math.pow(L, 4) / (384 * 29000 * r.required_moi_in4);
  assert.ok(near(defl, 1.0, 1e-9), "I reproduces the 1.0 in limit");
});

test("Guards: non-positive load/span/deflection", () => {
  assert.ok(compute({ w_kip_ft: 0, span_ft: 30, allow_defl_in: 1.0 }).error, "zero load refused");
  assert.ok(compute({ w_kip_ft: 1.0, span_ft: 30, allow_defl_in: 0 }).error, "zero deflection refused");
});
