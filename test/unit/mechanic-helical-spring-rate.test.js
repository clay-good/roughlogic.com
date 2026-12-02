// Helical spring rate: value-pin (calc-mechanic.js).
//
// computeHelicalSpringRate is the Machinery's Handbook / Shigley compression
// spring: k = G*d^4 / (8*D^3*Na) with the wire shear modulus G by material,
// wire diameter d, mean coil diameter D, and active coils Na; a good spring
// index D/d is 4-12. Only the generic bounds sweeps drove it; no test pinned the
// values. They are the spring-rate formula and the published shear moduli, not
// read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHelicalSpringRate } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const k = (G, d, D, Na) => (G * Math.pow(d, 4)) / (8 * Math.pow(D, 3) * Na);
const base = { wire_diameter_in: 0.080, mean_coil_diameter_in: 0.75, active_coils: 8, material: "hard-drawn" };

test("Spring rate k = G*d^4 / (8*D^3*Na)", () => {
  const r = computeHelicalSpringRate(base);
  assert.ok(near(r.spring_rate_lb_in, k(11500000, 0.080, 0.75, 8)), "k formula");
  // 0.080 in wire, 0.75 in coil, 8 active coils, hard-drawn -> ~17.45 lb/in.
  assert.ok(Math.abs(r.spring_rate_lb_in - 17.45) < 0.01, `~17.45 lb/in, got ${r.spring_rate_lb_in}`);
});

test("Shear modulus G by material (music 11.85e6, hard-drawn 11.5e6, phosphor bronze 6.0e6)", () => {
  assert.equal(computeHelicalSpringRate({ ...base, material: "music-wire" }).shear_modulus_psi, 11850000);
  assert.equal(computeHelicalSpringRate({ ...base, material: "hard-drawn" }).shear_modulus_psi, 11500000);
  assert.equal(computeHelicalSpringRate({ ...base, material: "stainless-302" }).shear_modulus_psi, 10000000);
  assert.equal(computeHelicalSpringRate({ ...base, material: "phosphor-bronze" }).shear_modulus_psi, 6000000);
});

test("Spring index D/d and its 4-12 band flags", () => {
  assert.ok(near(computeHelicalSpringRate(base).spring_index, 0.75 / 0.080), "D/d");
  assert.equal(computeHelicalSpringRate(base).index_flag, null, "9.4 is in the good band");
  assert.match(computeHelicalSpringRate({ ...base, mean_coil_diameter_in: 0.28 }).index_flag, /< 4/, "D/d = 3.5 flags low");
  assert.match(computeHelicalSpringRate({ ...base, mean_coil_diameter_in: 1.2 }).index_flag, /> 12/, "D/d = 15 flags high");
});

test("Rate scales with d^4, inversely with D^3 and Na", () => {
  const b = computeHelicalSpringRate(base);
  assert.ok(near(computeHelicalSpringRate({ ...base, wire_diameter_in: 0.160 }).spring_rate_lb_in, 16 * b.spring_rate_lb_in), "double d -> 16x");
  assert.ok(near(computeHelicalSpringRate({ ...base, mean_coil_diameter_in: 1.5 }).spring_rate_lb_in, b.spring_rate_lb_in / 8), "double D -> 1/8");
  assert.ok(near(computeHelicalSpringRate({ ...base, active_coils: 16 }).spring_rate_lb_in, b.spring_rate_lb_in / 2), "double Na -> 1/2");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeHelicalSpringRate({ ...base, wire_diameter_in: 0 }).error, "d <= 0");
  assert.ok(computeHelicalSpringRate({ ...base, mean_coil_diameter_in: 0.05 }).error, "D not > d");
  assert.ok(computeHelicalSpringRate({ ...base, active_coils: 0 }).error, "Na <= 0");
  assert.ok(computeHelicalSpringRate({ ...base, material: "titanium" }).error, "unknown material");
});
