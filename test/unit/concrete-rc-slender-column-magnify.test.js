// ACI 318-19 nonsway moment magnifier: value-pin (calc-concrete.js).
//
// computeRcSlenderColumnMagnify is ACI 318-19 6.6.4.5: Cm = 0.6 - 0.4*(M1/M2)
// (M1/M2 negative for single curvature), Pc = pi^2*EI/(k*lu)^2,
// delta_ns = max(Cm/(1 - Pu/(0.75*Pc)), 1.0), and Mc = delta_ns*max(M2, M2,min)
// with M2,min = Pu*(0.6 + 0.03*h) applied BEFORE magnification (6.6.4.5.4). Only
// the generic bounds sweeps drove it; no test pinned the values. These are the
// ACI 6.6.4.5 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcSlenderColumnMagnify } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Example: single-curvature column, full magnifier chain", () => {
  const r = computeRcSlenderColumnMagnify({ factored_axial_kip: 200, end_moment_m2_kft: 80, end_moment_m1_kft: -50, unbraced_len_ft: 14, eff_length_k: 1.0, eff_stiffness_ei: 1500000, column_dim_h_in: 16 });
  assert.ok(near(r.cm, 0.6 - 0.4 * (-50 / 80)), "Cm = 0.6 - 0.4 M1/M2 = 0.85");
  assert.ok(near(r.cm, 0.85), "Cm 0.85");
  const pc = Math.PI * Math.PI * 1500000 / Math.pow(1.0 * 14 * 12, 2);
  assert.ok(near(r.pc_kip, pc), "Pc = pi^2 EI/(k lu)^2");
  assert.ok(Math.abs(r.pc_kip - 524.5) < 0.5, `Pc ~524.5 kip, got ${r.pc_kip}`);
  assert.ok(near(r.delta_ns, Math.max(0.85 / (1 - 200 / (0.75 * r.pc_kip)), 1.0)), "delta_ns formula");
  assert.ok(Math.abs(r.delta_ns - 1.729) < 0.01, `delta ~1.729, got ${r.delta_ns}`);
  assert.ok(near(r.m2_min_kft, 200 * (0.6 + 0.03 * 16) / 12), "M2,min = Pu(0.6+0.03h)/12");
  assert.ok(near(r.m2_min_kft, 18.0), "M2,min = 18.0 kip-ft");
  assert.ok(near(r.m2_used_kft, 80), "M2 governs over M2,min here");
  assert.ok(near(r.mc_kft, r.delta_ns * 80), "Mc = delta_ns M2_used");
  assert.ok(Math.abs(r.mc_kft - 138.3) < 0.1, `Mc ~138.3 kip-ft, got ${r.mc_kft}`);
});

test("Cm follows the 2019 sign convention (single curvature raises it)", () => {
  const base = { factored_axial_kip: 200, end_moment_m2_kft: 80, unbraced_len_ft: 14, eff_length_k: 1.0, eff_stiffness_ei: 1500000, column_dim_h_in: 16 };
  assert.ok(near(computeRcSlenderColumnMagnify({ ...base, end_moment_m1_kft: -80 }).cm, 1.0), "single curvature M1=-M2 -> Cm 1.0");
  assert.ok(near(computeRcSlenderColumnMagnify({ ...base, end_moment_m1_kft: 80 }).cm, 0.2), "double curvature M1=M2 -> Cm 0.2");
  assert.ok(near(computeRcSlenderColumnMagnify({ ...base, end_moment_m1_kft: 0 }).cm, 0.6), "M1=0 -> Cm 0.6");
});

test("M2,min is applied before magnification (floor on M2, not on Mc)", () => {
  const r = computeRcSlenderColumnMagnify({ factored_axial_kip: 200, end_moment_m2_kft: 10, end_moment_m1_kft: 0, unbraced_len_ft: 14, eff_length_k: 1.0, eff_stiffness_ei: 1500000, column_dim_h_in: 16 });
  assert.ok(near(r.m2_min_kft, 18.0), "M2,min 18.0 > M2 10");
  assert.ok(near(r.m2_used_kft, 18.0), "M2 floored to M2,min BEFORE magnifying");
  assert.ok(near(r.mc_kft, r.delta_ns * 18.0), "Mc = delta_ns * M2,min");
});

test("delta_ns is floored at 1.0", () => {
  const r = computeRcSlenderColumnMagnify({ factored_axial_kip: 10, end_moment_m2_kft: 80, end_moment_m1_kft: 80, unbraced_len_ft: 14, eff_length_k: 1.0, eff_stiffness_ei: 1500000, column_dim_h_in: 16 });
  assert.ok(near(r.delta_ns, 1.0), "small Pu, low Cm -> magnifier floored at 1.0");
});

test("Buckling and invalid inputs are refused", () => {
  assert.ok(computeRcSlenderColumnMagnify({ factored_axial_kip: 400, end_moment_m2_kft: 80, end_moment_m1_kft: -50, unbraced_len_ft: 14, eff_length_k: 1.0, eff_stiffness_ei: 1500000, column_dim_h_in: 16 }).error, "Pu >= 0.75 Pc");
  assert.ok(computeRcSlenderColumnMagnify({ factored_axial_kip: 0, end_moment_m2_kft: 80, unbraced_len_ft: 14, eff_length_k: 1.0, eff_stiffness_ei: 1500000, column_dim_h_in: 16 }).error, "Pu <= 0");
  assert.ok(computeRcSlenderColumnMagnify({ factored_axial_kip: 200, end_moment_m2_kft: 80, end_moment_m1_kft: -90, unbraced_len_ft: 14, eff_length_k: 1.0, eff_stiffness_ei: 1500000, column_dim_h_in: 16 }).error, "|M1| > M2");
});
