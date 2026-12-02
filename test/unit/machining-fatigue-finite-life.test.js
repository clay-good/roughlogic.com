// Finite-life S-N (Basquin) line for steel: value-pin (calc-machining.js).
//
// computeFatigueFiniteLife is Shigley's idealized S-N line between f*Sut at 1,000
// cycles and the corrected endurance limit Se at 1,000,000: a = (f*Sut)^2/Se,
// b = -(1/3) log10(f*Sut/Se), fatigue strength Sf = a*N^b, and the life at a
// reversed stress N = (sa/a)^(1/b). Only the generic bounds sweeps drove it; no
// test pinned the values. They are the Shigley Eqs. 6-13..6-16, not read from the
// code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFatigueFiniteLife } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { ultimate_strength_psi: 90000, endurance_limit_psi: 45000, fatigue_fraction: 0.86, cycles: 10000, alternating_stress_psi: 55000 };

test("S-N constants a = (f*Sut)^2/Se and b = -(1/3)log10(f*Sut/Se)", () => {
  const r = computeFatigueFiniteLife(base);
  assert.equal(r.f_used, 0.86, "entered f is used");
  const s1000 = 0.86 * 90000; // 77,400 psi
  assert.ok(near(r.coefficient_a_psi, (s1000 * s1000) / 45000), "a = (f Sut)^2/Se");
  assert.ok(near(r.exponent_b, -Math.log10(s1000 / 45000) / 3), "b = -(1/3)log10(f Sut/Se)");
  assert.ok(r.exponent_b < 0, "the line slopes down");
});

test("Fatigue strength Sf = a*N^b at N cycles, between Se and f*Sut", () => {
  const r = computeFatigueFiniteLife(base);
  assert.ok(near(r.strength_at_cycles_psi, r.coefficient_a_psi * Math.pow(10000, r.exponent_b)), "Sf = a N^b");
  assert.ok(Math.abs(r.strength_at_cycles_psi - 64599) < 400, `~64,600 psi, got ${r.strength_at_cycles_psi}`);
  assert.ok(r.strength_at_cycles_psi > 45000 && r.strength_at_cycles_psi < 0.86 * 90000, "between Se and f Sut");
});

test("Life N = (sa/a)^(1/b); round-trips with the strength line", () => {
  const r = computeFatigueFiniteLife(base);
  assert.ok(near(r.life_cycles, Math.pow(55000 / r.coefficient_a_psi, 1 / r.exponent_b)), "N = (sa/a)^(1/b)");
  // round trip: the strength at that life equals the driving stress
  const back = r.coefficient_a_psi * Math.pow(r.life_cycles, r.exponent_b);
  assert.ok(near(back, 55000, 1e-6), "Sf(life) = sa");
});

test("Stress at or below Se is infinite life; above f*Sut is low-cycle", () => {
  assert.ok(/infinite/i.test(computeFatigueFiniteLife({ ...base, alternating_stress_psi: 45000 }).life_note), "sa = Se -> infinite");
  assert.ok(/1,000 cycles|low-cycle/i.test(computeFatigueFiniteLife({ ...base, alternating_stress_psi: 80000 }).life_note), "sa > f Sut -> low-cycle");
});

test("Shigley's f fit is used when f is blank (0.9 below 70 kpsi)", () => {
  const r = computeFatigueFiniteLife({ ultimate_strength_psi: 60000, endurance_limit_psi: 25000, cycles: 10000 });
  assert.equal(r.f_used, 0.9, "f = 0.9 for Sut < 70 kpsi");
  assert.equal(r.f_entered, false, "fit, not entered");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeFatigueFiniteLife({ ...base, ultimate_strength_psi: 90 }).error, "Sut in kpsi");
  assert.ok(computeFatigueFiniteLife({ ...base, endurance_limit_psi: 0 }).error, "Se <= 0");
  assert.ok(computeFatigueFiniteLife({ ...base, cycles: 500, alternating_stress_psi: 0 }).error, "N below 10^3");
  assert.ok(computeFatigueFiniteLife({ ...base, fatigue_fraction: 1.5 }).error, "f out of range");
});
