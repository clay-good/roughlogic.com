// Boring-bar max overhang (deflection-limited): value-pin (calc-machining.js).
//
// computeBoringBarMaxOverhang: inverse of the cantilever deflection delta = F L^3 / (3 E I) with a solid
//   round section I = pi d^4 / 64, so L_max = (3 E I delta / F)^(1/3); L/d is reported against the
//   chatter limit (steel stable to about 4:1). Only the generic sweeps drove it. The section modulus and
//   the cube-root overhang are authored here from beam theory, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoringBarMaxOverhang as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.75 in bar, 100 lb, 0.0154524 in limit, 30e6 psi -> ~6.0 in overhang, L/d 8", () => {
  const r = compute({ d_in: 0.75, f_lb: 100, allowable_deflection_in: 0.0154524, e_psi: 30e6 });
  const I = (Math.PI * Math.pow(0.75, 4)) / 64;
  assert.ok(near(r.i_in4, I), "pi d^4 / 64");
  assert.ok(near(r.max_overhang_in, Math.cbrt(3 * 30e6 * I * 0.0154524 / 100)), "(3 E I delta / F)^(1/3)");
  assert.ok(near(r.max_overhang_in, 6.0, 1e-3), "~6.0 in by construction");
  assert.ok(near(r.ld, r.max_overhang_in / 0.75), "L/d");
  assert.ok(near(r.ld, 8.0, 1e-3), "6.0 / 0.75 = 8");
});

test("The default modulus is steel, 30e6 psi", () => {
  const explicit = compute({ d_in: 0.75, f_lb: 100, allowable_deflection_in: 0.0154524, e_psi: 30e6 });
  const defaulted = compute({ d_in: 0.75, f_lb: 100, allowable_deflection_in: 0.0154524 });
  assert.ok(near(defaulted.max_overhang_in, explicit.max_overhang_in), "omitted E defaults to 30e6");
});

test("Guards: non-positive diameter, force, deflection, modulus", () => {
  assert.ok(compute({ d_in: 0, f_lb: 100, allowable_deflection_in: 0.01 }).error, "zero diameter refused");
  assert.ok(compute({ d_in: 0.75, f_lb: 0, allowable_deflection_in: 0.01 }).error, "zero force refused");
  assert.ok(compute({ d_in: 0.75, f_lb: 100, allowable_deflection_in: 0 }).error, "zero deflection refused");
  assert.ok(compute({ d_in: 0.75, f_lb: 100, allowable_deflection_in: 0.01, e_psi: 0 }).error, "zero modulus refused");
});
