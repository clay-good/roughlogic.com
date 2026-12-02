// ACI 318-19 doubly-reinforced beam flexure: value-pin (calc-concrete.js).
//
// computeRcDoublyReinforced solves the force balance
// 0.85*f'c*b*beta1*c + A's*f's = As*fs for c (both steels at their strain-
// compatible stress, f = Es*0.003*(..)/c capped at fy), then Mn about the
// tension steel and phi from ACI 318-19 21.2.2 (tension-controlled at eps_t >=
// eps_ty + 0.003, the 2019 replacement for the fixed 0.005). Where both steels
// yield this equals the closed form a = (As - A's)*fy/(0.85*f'c*b). Only the
// generic bounds sweeps drove it; no test pinned the values. These are the ACI
// flexure equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcDoublyReinforced } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const Es = 29e6;

test("Both-yield section matches the closed form a = (As - A's) fy / (0.85 f'c b)", () => {
  const r = computeRcDoublyReinforced({ b_in: 14, d_in: 22, dp_in: 2.0, as_in2: 8.0, asp_in2: 3.0, fc_psi: 4000, fy_psi: 60000 });
  assert.ok(near(r.beta1, 0.85), "beta1 = 0.85 at f'c = 4000");
  const a_closed = (8.0 - 3.0) * 60000 / (0.85 * 4000 * 14); // 6.3025 in
  assert.ok(Math.abs(r.a_in - a_closed) < 1e-4, `a ~6.303 in, got ${r.a_in}`);
  assert.ok(Math.abs(r.c_in - a_closed / 0.85) < 1e-4, `c = a/beta1 ~7.415 in, got ${r.c_in}`);
  assert.equal(r.tension_yields, true, "tension steel yields");
  assert.equal(r.comp_yields, true, "compression steel yields (eps's ~0.00219 >= eps_ty)");
  // Mn = (As-A's) fy (d - a/2) + A's fy (d - d') when both yield
  const mn_closed = (5 * 60000 * (22 - a_closed / 2) + 3 * 60000 * (22 - 2.0)) / 12000;
  assert.ok(Math.abs(r.mn_kipft - mn_closed) < 0.1, `Mn ~771.2 kip-ft, got ${r.mn_kipft}`);
  assert.equal(r.tension_controlled, true, "tension-controlled");
  assert.ok(near(r.phi, 0.90), "phi = 0.90");
  assert.ok(Math.abs(r.phi_mn_kipft - 0.90 * mn_closed) < 0.1, "phi Mn = 0.90 Mn");
});

test("The returned c satisfies the strain-compatibility force balance", () => {
  const r = computeRcDoublyReinforced({ b_in: 14, d_in: 22, dp_in: 2.0, as_in2: 8.0, asp_in2: 3.0, fc_psi: 4000, fy_psi: 60000 });
  const c = r.c_in, fy = 60000, beta1 = 0.85;
  const fs = Math.min(fy, Es * 0.003 * (22 - c) / c);
  const fsp = Math.max(-fy, Math.min(fy, Es * 0.003 * (c - 2.0) / c));
  const residual = 0.85 * 4000 * 14 * beta1 * c + 3.0 * fsp - 8.0 * fs;
  assert.ok(Math.abs(residual) < 1, `force balance ~0, residual ${residual} lb`);
  assert.ok(near(r.fs_psi, fs), "fs at c");
  assert.ok(near(r.fsp_psi, fsp), "f's at c");
});

test("An over-reinforced section is compression-controlled, tension steel below yield", () => {
  const r = computeRcDoublyReinforced({ b_in: 14, d_in: 22, dp_in: 2.0, as_in2: 12.0, asp_in2: 1.0, fc_psi: 4000, fy_psi: 60000 });
  assert.equal(r.tension_yields, false, "heavy tension steel does not yield");
  assert.ok(r.fs_psi < 60000, `fs ${r.fs_psi} < fy`);
  assert.equal(r.tension_controlled, false, "not tension-controlled");
  assert.ok(near(r.phi, 0.65), "eps_t <= eps_ty -> phi = 0.65");
});

test("The tension-controlled limit is eps_ty + 0.003 (2019), not the fixed 0.005", () => {
  const r = computeRcDoublyReinforced({ b_in: 14, d_in: 22, dp_in: 2.0, as_in2: 8.0, asp_in2: 3.0, fc_psi: 4000, fy_psi: 60000 });
  assert.ok(near(r.eps_y, 60000 / Es), "eps_ty = fy/Es");
  assert.ok(near(r.tc_limit, 60000 / Es + 0.003), "tc limit = eps_ty + 0.003");
});

test("Invalid geometry and inputs are refused", () => {
  assert.ok(computeRcDoublyReinforced({ b_in: 0, d_in: 22, dp_in: 2, as_in2: 8, asp_in2: 3, fc_psi: 4000, fy_psi: 60000 }).error, "b <= 0");
  assert.ok(computeRcDoublyReinforced({ b_in: 14, d_in: 22, dp_in: 22, as_in2: 8, asp_in2: 3, fc_psi: 4000, fy_psi: 60000 }).error, "d' >= d");
  assert.ok(computeRcDoublyReinforced({ b_in: 14, d_in: 22, dp_in: 2, as_in2: 3, asp_in2: 3, fc_psi: 4000, fy_psi: 60000 }).error, "As must exceed A's");
  assert.ok(computeRcDoublyReinforced({ b_in: 14, d_in: 22, dp_in: 2, as_in2: 8, asp_in2: -1, fc_psi: 4000, fy_psi: 60000 }).error, "A's < 0");
});
