// Fan affinity laws: value-pin (calc-hvacairside.js).
//
// computeFanAffinityLaws scales a fixed fan to a new speed: airflow with speed
// (Q2 = Q1*r), static pressure with the square (SP2 = SP1*r^2), and brake
// horsepower with the cube (BHP2 = BHP1*r^3), r = N2/N1. The cube law is why a
// small speed cut saves large power (the basis of VFD energy savings). Only the
// generic bounds sweeps drove it; no test pinned the values. They are the AMCA /
// ASHRAE affinity relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFanAffinityLaws } from "../../calc-hvacairside.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { q1_cfm: 10000, sp1_inwg: 1.0, bhp1_hp: 5.0, n1: 900, n2: 1200 };

test("Speed ratio r = N2/N1", () => {
  assert.ok(near(computeFanAffinityLaws(base).r, 1200 / 900), "r = N2/N1");
});

test("Airflow scales linearly, static as the square, power as the cube", () => {
  const r = computeFanAffinityLaws(base);
  const ratio = 1200 / 900;
  assert.ok(near(r.q2_cfm, 10000 * ratio), "Q2 = Q1 r");
  assert.ok(near(r.sp2_inwg, 1.0 * ratio * ratio), "SP2 = SP1 r^2");
  assert.ok(near(r.bhp2_hp, 5.0 * ratio * ratio * ratio), "BHP2 = BHP1 r^3");
  // Example figures.
  assert.ok(Math.abs(r.q2_cfm - 13333.3) < 0.1 && Math.abs(r.sp2_inwg - 1.7778) < 0.001 && Math.abs(r.bhp2_hp - 11.852) < 0.001, "example outputs");
});

test("The cube law: a 25% speed cut drops power to ~42% (a ~58% saving)", () => {
  const r = computeFanAffinityLaws({ ...base, n1: 1000, n2: 750 });
  assert.ok(near(r.r, 0.75), "r = 0.75");
  assert.ok(near(r.bhp2_hp, 5.0 * Math.pow(0.75, 3)), "BHP2 = BHP1 * 0.75^3");
  assert.ok(Math.abs(r.bhp2_hp / 5.0 - 0.4219) < 0.001, "power -> ~42%");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeFanAffinityLaws({ ...base, n1: 0 }).error, "N1 <= 0");
  assert.ok(computeFanAffinityLaws({ ...base, n2: 0 }).error, "N2 <= 0");
  assert.ok(computeFanAffinityLaws({ ...base, q1_cfm: -1 }).error, "negative Q1");
  assert.ok(computeFanAffinityLaws({ ...base, bhp1_hp: -1 }).error, "negative BHP1");
});
