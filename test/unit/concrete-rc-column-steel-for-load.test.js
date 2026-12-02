// ACI 318-19 tied-column steel for a target load: value-pin (calc-concrete.js).
//
// computeRcColumnSteelForLoad inverts the concentric tied-column cap
// phi Pn = 0.52 * [0.85*f'c*(Ag-Ast) + fy*Ast] (0.52 = 0.80*0.65) for the steel:
// Ast = (phi Pn / 0.52 - 0.85*f'c*Ag) / (fy - 0.85*f'c), fy capped at 80 ksi,
// reported as the larger of the strength requirement and the 10.6.1 1% minimum.
// Only the generic bounds sweeps drove it; no test pinned the values. These are
// the ACI 22.4.2 relations, not read from the code -- the round-trip feeds the
// result back through the forward computeRcColumnAxial.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcColumnSteelForLoad, computeRcColumnAxial } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Example: strength governs, Ast from the inverted phi Pn formula", () => {
  const r = computeRcColumnSteelForLoad({ target_load_kip: 639, b_in: 16, h_in: 16, fc_psi: 4000, fy_psi: 60000 });
  assert.ok(near(r.ag_in2, 256), "Ag = b h = 256 in^2");
  const ast = (639 * 1000 / 0.52 - 0.85 * 4000 * 256) / (60000 - 0.85 * 4000);
  assert.ok(Math.abs(r.ast_required_in2 - ast) < 1e-6, "Ast matches the closed form");
  assert.ok(Math.abs(r.ast_required_in2 - 6.333) < 0.01, `Ast ~6.33 in^2, got ${r.ast_required_in2}`);
  assert.equal(r.governs, "strength", "strength governs above the 1% floor");
  assert.ok(near(r.ast_min_in2, 0.01 * 256), "1% min = 2.56 in^2");
  assert.ok(near(r.ast_max_in2, 0.08 * 256), "8% max = 20.48 in^2");
  assert.equal(r.over_max, false, "within the 1-8% band");
});

test("Round-trip: the required Ast develops the target phi Pn in the forward tile", () => {
  const r = computeRcColumnSteelForLoad({ target_load_kip: 639, b_in: 16, h_in: 16, fc_psi: 4000, fy_psi: 60000 });
  const fwd = computeRcColumnAxial({ b_in: 16, h_in: 16, fc_psi: 4000, fy_psi: 60000, ast_in2: r.ast_required_in2 });
  assert.ok(Math.abs(fwd.phi_pn_kip - 639) < 0.5, `forward phi Pn ~639 kip, got ${fwd.phi_pn_kip}`);
});

test("A lightly loaded column is governed by the 1% minimum", () => {
  const r = computeRcColumnSteelForLoad({ target_load_kip: 100, b_in: 16, h_in: 16, fc_psi: 4000, fy_psi: 60000 });
  assert.ok(near(r.ast_required_in2, 0.01 * 256), "Ast floored at 1% = 2.56 in^2");
  assert.equal(r.governs, "the ACI 10.6.1 1% minimum", "minimum governs");
});

test("A tiny column under a heavy load exceeds the 8% maximum", () => {
  const r = computeRcColumnSteelForLoad({ target_load_kip: 2000, b_in: 12, h_in: 12, fc_psi: 4000, fy_psi: 60000 });
  assert.equal(r.over_max, true, "strength requirement exceeds 8% -> section too small");
  assert.ok(r.ast_required_in2 > r.ast_max_in2, "Ast above the 8% cap");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeRcColumnSteelForLoad({ target_load_kip: 0, b_in: 16, h_in: 16, fc_psi: 4000, fy_psi: 60000 }).error, "load <= 0");
  assert.ok(computeRcColumnSteelForLoad({ target_load_kip: 639, b_in: 0, h_in: 16, fc_psi: 4000, fy_psi: 60000 }).error, "b <= 0");
  assert.ok(computeRcColumnSteelForLoad({ target_load_kip: 639, b_in: 16, h_in: 16, fc_psi: 0, fy_psi: 60000 }).error, "f'c <= 0");
});
