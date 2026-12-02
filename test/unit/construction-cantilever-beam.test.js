// Cantilever beam (tip point load and/or UDL): value-pin (calc-construction.js).
//
// computeCantileverBeam is the fixed-end cantilever from beam theory (Roark /
// AISC beam diagrams): at the support the moment is M = P*L + w*L^2/2 and the
// shear V = P + w*L; the tip deflection is delta = P*L^3/(3EI) + w*L^4/(8EI)
// with L in inches and w in lb/in. Only the generic bounds sweeps drove it; no
// test pinned the mechanics. Values are derived here from the beam formulas,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCantileverBeam } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Tip point load: M = P*L, V = P, delta = P*L^3/(3EI)", () => {
  const E = 29e6, I = 53, P = 2000, Lft = 6, Lin = Lft * 12;
  const r = computeCantileverBeam({ L_ft: Lft, P_lb: P, w_plf: 0, E_psi: E, I_in4: I });
  assert.ok(near(r.M_lbft, P * Lft), "M = P*L (lb-ft)");
  assert.ok(near(r.V_lb, P), "V = P");
  assert.ok(near(r.delta_in, (P * Lin ** 3) / (3 * E * I)), "delta = P L^3/(3EI)");
  // The documented example: 2000 lb at 6 ft on I=53 in^4 deflects ~0.162 in.
  assert.ok(Math.abs(r.delta_in - 0.1619) < 0.001, `~0.162 in, got ${r.delta_in}`);
  assert.ok(near(r.span_ratio, Lin / r.delta_in), "span_ratio = L_in / delta");
});

test("Uniform load: M = w*L^2/2, V = w*L, delta = (w/12)*L_in^4/(8EI)", () => {
  const E = 29e6, I = 100, w = 500, Lft = 10, Lin = Lft * 12;
  const r = computeCantileverBeam({ L_ft: Lft, P_lb: 0, w_plf: w, E_psi: E, I_in4: I });
  assert.ok(near(r.M_lbft, (w * Lft * Lft) / 2), "M = w L^2/2 (lb-ft)");
  assert.ok(near(r.V_lb, w * Lft), "V = w L");
  assert.ok(near(r.delta_in, (w / 12) * Lin ** 4 / (8 * E * I)), "delta = w L^4/(8EI)");
});

test("Combined load superposes the point-load and UDL terms", () => {
  const args = { L_ft: 8, P_lb: 1500, w_plf: 300, E_psi: 29e6, I_in4: 120 };
  const both = computeCantileverBeam(args);
  const tip = computeCantileverBeam({ ...args, w_plf: 0 });
  const udl = computeCantileverBeam({ ...args, P_lb: 0 });
  assert.ok(near(both.M_lbft, tip.M_lbft + udl.M_lbft), "moments add");
  assert.ok(near(both.V_lb, tip.V_lb + udl.V_lb), "shears add");
  assert.ok(near(both.delta_in, tip.delta_in + udl.delta_in), "deflections add");
});

test("Equal total load: a UDL makes half the moment and 3/8 the tip deflection of a tip point load", () => {
  const E = 29e6, I = 80, Lft = 12, W = 3600; // total force, lb
  const point = computeCantileverBeam({ L_ft: Lft, P_lb: W, w_plf: 0, E_psi: E, I_in4: I });
  const udl = computeCantileverBeam({ L_ft: Lft, P_lb: 0, w_plf: W / Lft, E_psi: E, I_in4: I });
  assert.ok(near(udl.M_lbft, point.M_lbft / 2), "UDL moment is half (resultant at mid-span)");
  assert.ok(near(udl.delta_in, point.delta_in * 3 / 8), "UDL tip deflection is 3/8 of the point-load case");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeCantileverBeam({ L_ft: 0, P_lb: 2000, E_psi: 29e6, I_in4: 53 }).error, "L <= 0");
  assert.ok(computeCantileverBeam({ L_ft: 6, P_lb: 2000, E_psi: 0, I_in4: 53 }).error, "E <= 0");
  assert.ok(computeCantileverBeam({ L_ft: 6, P_lb: 2000, E_psi: 29e6, I_in4: 0 }).error, "I <= 0");
  assert.ok(computeCantileverBeam({ L_ft: 6, P_lb: 0, w_plf: 0, E_psi: 29e6, I_in4: 53 }).error, "no load");
  assert.ok(computeCantileverBeam({ L_ft: 6, P_lb: -100, E_psi: 29e6, I_in4: 53 }).error, "negative load");
});
