// Taping normal tension: value-pin (calc-survey.js).
//
// computeTapingNormalTension: the pull at which the tension stretch cancels the sag shortening solves
//   P^2 (P - P0) = A E W^2 / 24 with W = w L; at that pull the sag and pull corrections cancel. Only the
//   generic sweeps drove it. Values authored from the normal-tension equation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTapingNormalTension as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 ft tape, w 0.02, A 0.006, P0 10, E 29e6: normal tension ~ 34.444 lb", () => {
  const L = 100, w = 0.02, A = 0.006, P0 = 10, E = 29e6;
  const W = w * L, rhs = A * E * W * W / 24;
  // independent bisection of P^2 (P - P0) = rhs
  let lo = P0, hi = P0 + 1;
  while (hi * hi * (hi - P0) < rhs) hi *= 2;
  for (let i = 0; i < 300; i++) { const m = (lo + hi) / 2; if (m * m * (m - P0) < rhs) lo = m; else hi = m; }
  const Pn = (lo + hi) / 2;
  const r = compute({ span_ft: L, tape_weight_plf: w, tape_area_in2: A, standard_pull_lb: P0, e_psi: E });
  assert.ok(near(r.normal_tension_lb, Pn, 1e-7), "solves the cubic");
  assert.ok(Math.abs(r.normal_tension_lb - 34.444) < 1e-3, "~34.444 lb");
  assert.ok(near(r.span_weight_lb, W), "W = w L");
});

test("At normal tension the sag and pull corrections cancel to ~0", () => {
  const r = compute({ span_ft: 100, tape_weight_plf: 0.02, tape_area_in2: 0.006, standard_pull_lb: 10, e_psi: 29e6 });
  assert.ok(Math.abs(r.residual_at_normal_ft) < 1e-7, "net correction ~ 0 at normal tension");
  assert.ok(r.sag_at_normal_ft < 0 && r.pull_at_normal_ft > 0, "they are equal and opposite");
});

test("A weightless tape needs only the standardization pull (no sag to cancel)", () => {
  const r = compute({ span_ft: 100, tape_weight_plf: 0, tape_area_in2: 0.006, standard_pull_lb: 10, e_psi: 29e6 });
  assert.ok(near(r.normal_tension_lb, 10), "no weight -> P0");
});

test("Guards: non-positive span, area, or modulus", () => {
  assert.ok(compute({ span_ft: 0 }).error, "zero span");
  assert.ok(compute({ span_ft: 100, tape_area_in2: 0 }).error, "zero area");
  assert.ok(compute({ span_ft: 100, e_psi: 0 }).error, "zero modulus");
});
