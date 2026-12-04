// Steel-tape distance corrections: value-pin (calc-survey.js).
//
// computeTapingCorrections: Ct = alpha (T - T0) L, Ch = -h^2/(2L), Cp = (P - P0) L/(A E),
//   Cs = -w^2 L^3/(24 P^2); corrected = L + Ct + Ch + Cp + Cs. Only the generic sweeps drove it.
//   Values authored from the standard tape corrections, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTapingCorrections as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("All four corrections on a 100 ft steel tape", () => {
  const l = 100, t = 90, t0 = 68, alpha = 6.45e-6, h = 3, p = 20, p0 = 10, a = 0.005, e = 29e6, w = 0.02;
  const r = compute({ l_ft: l, t_f: t, t0_f: t0, h_ft: h, p_lb: p, p0_lb: p0, a_in2: a, w_plf: w, alpha_f: alpha, e_psi: e });
  assert.ok(near(r.ct_ft, alpha * (t - t0) * l), "Ct = alpha (T - T0) L");
  assert.ok(near(r.ch_ft, -(h * h) / (2 * l)), "Ch = -h^2/(2L)");
  assert.ok(near(r.cp_ft, ((p - p0) * l) / (a * e)), "Cp = (P - P0) L/(A E)");
  assert.ok(near(r.cs_ft, -(w * w * Math.pow(l, 3)) / (24 * p * p)), "Cs = -w^2 L^3/(24 P^2)");
  assert.ok(near(r.corrected_ft, l + r.ct_ft + r.ch_ft + r.cp_ft + r.cs_ft), "corrected is the sum");
});

test("Temperature at standard (T = T0) gives zero temperature correction", () => {
  const r = compute({ l_ft: 100, t_f: 68, t0_f: 68 });
  assert.ok(near(r.ct_ft, 0), "no temperature correction at standard");
});

test("A warm tape reads short, so Ct is positive (adds length)", () => {
  const r = compute({ l_ft: 100, t_f: 100, t0_f: 68 });
  assert.ok(r.ct_ft > 0, "warm tape -> positive correction");
});

test("Guards: non-positive length, elevation difference >= slope length", () => {
  assert.ok(compute({ l_ft: 0 }).error, "zero length");
  assert.ok(compute({ l_ft: 100, h_ft: 100 }).error, "h = L refused");
});
