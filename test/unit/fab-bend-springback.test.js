// Sheet-metal bend springback (Machinery's Handbook): value-pin (calc-fab.js).
//
// computeBendSpringback: x = Ri x yield / (E x thickness); Ks = Ri/Rf = 4x^3 - 3x + 1; released radius
//   Rf = Ri / Ks (larger than the tool radius). Valid for x < 0.5. Only the generic sweeps drove it.
//   The relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBendSpringback as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1 in tool radius, 0.1 in, 50 ksi, 29e6 psi steel -> Ks 0.9483, Rf 1.0545 (+5.45%)", () => {
  const r = compute({ tool_radius_in: 1.0, thickness_in: 0.1, yield_strength_psi: 50000, modulus_psi: 29000000 });
  const x = 1.0 * 50000 / (29000000 * 0.1);
  assert.ok(near(r.springback_factor_ks, 4 * x ** 3 - 3 * x + 1), "Ks = 4x^3 - 3x + 1 = 0.9483");
  assert.ok(near(r.final_radius_in, 1.0 / r.springback_factor_ks), "Rf = Ri / Ks = 1.0545 in");
  assert.ok(near(r.radius_growth_pct, 100 * (r.final_radius_in - 1.0) / 1.0), "+5.45% growth");
  assert.ok(r.final_radius_in > 1.0, "the bend springs open (Rf > tool radius)");
});

test("A springier part (higher yield/E) springs back more", () => {
  const steel = compute({ tool_radius_in: 1.0, thickness_in: 0.1, yield_strength_psi: 50000, modulus_psi: 29000000 });
  const hiYield = compute({ tool_radius_in: 1.0, thickness_in: 0.1, yield_strength_psi: 90000, modulus_psi: 29000000 });
  assert.ok(hiYield.final_radius_in > steel.final_radius_in, "higher yield -> more springback");
});

test("Guards: out-of-range x (too large a radius), non-positive thickness/yield/modulus", () => {
  assert.ok(compute({ tool_radius_in: 100, thickness_in: 0.1, yield_strength_psi: 50000, modulus_psi: 29000000 }).error, "x >= 0.5 refused");
  assert.ok(compute({ tool_radius_in: 1.0, thickness_in: 0, yield_strength_psi: 50000, modulus_psi: 29000000 }).error, "zero thickness refused");
  assert.ok(compute({ tool_radius_in: 1.0, thickness_in: 0.1, yield_strength_psi: 0, modulus_psi: 29000000 }).error, "zero yield refused");
  assert.ok(compute({ tool_radius_in: 1.0, thickness_in: 0.1, yield_strength_psi: 50000, modulus_psi: 0 }).error, "zero modulus refused");
});
