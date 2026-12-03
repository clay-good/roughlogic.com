// Helical torsion spring rate, torque, and bending stress: value-pin (calc-mechanic.js).
//
// computeTorsionSpringRate is the Shigley / Machinery's Handbook relation (wire in BENDING):
//   k' = d^4 E / (10.8 D Na)  in-lbf per turn ; per-degree = k'/360
//   T = k' (deg/360) ; Wahl Kb = (4C^2 - C - 1)/(4C(C-1)), C = D/d
//   bending stress = Kb x 32 T / (pi d^3)
// Only the generic sweeps drove it. The 10.8 rate divisor (E, not G), the per-turn torque, and
// the Wahl bending factor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTorsionSpringRate } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
// music wire (ASTM A228): E = 29,500,000 psi.
const E = 29500000;

test("0.1875 wire, 1.5 coil, 30 active, 90 deg wind-up, music wire -> 75.0 in-lbf/turn", () => {
  const d = 0.1875, D = 1.5, Na = 30, deg = 90;
  const r = computeTorsionSpringRate({ wire_diameter_in: d, mean_coil_diameter_in: D, active_coils: Na, deflection_deg: deg, material: "music-wire" });
  const C = D / d;
  assert.ok(near(r.youngs_modulus_psi, E), "uses Young's modulus (bending), not G");
  assert.ok(near(r.rate_in_lb_per_turn, Math.pow(d, 4) * E / (10.8 * D * Na)), "k' = d^4 E / (10.8 D Na)");
  assert.ok(near(r.rate_in_lb_per_turn, 75.02237955729164));
  assert.ok(near(r.rate_in_lb_per_deg, r.rate_in_lb_per_turn / 360), "per-degree rate");
  assert.ok(near(r.torque_in_lb, r.rate_in_lb_per_turn * (deg / 360)), "T = k' (deg/360)");
  assert.ok(near(r.torque_in_lb, 18.75559488932291));
  assert.ok(near(r.wahl_kb, (4 * C * C - C - 1) / (4 * C * (C - 1))), "Wahl bending factor Kb");
  assert.ok(near(r.bending_stress_psi, r.wahl_kb * 32 * r.torque_in_lb / (Math.PI * Math.pow(d, 3))), "sigma = Kb 32 T / (pi d^3)");
  assert.ok(near(r.bending_stress_psi, 31957.74065363467));
  assert.ok(near(r.spring_index, C));
});

test("Torque and stress scale linearly with wind-up: a full turn is 4x the 90-degree value", () => {
  const q = computeTorsionSpringRate({ wire_diameter_in: 0.1875, mean_coil_diameter_in: 1.5, active_coils: 30, deflection_deg: 90, material: "music-wire" });
  const full = computeTorsionSpringRate({ wire_diameter_in: 0.1875, mean_coil_diameter_in: 1.5, active_coils: 30, deflection_deg: 360, material: "music-wire" });
  assert.ok(near(full.torque_in_lb, q.torque_in_lb * 4), "360 deg is 4x the 90 deg torque");
  assert.ok(near(full.bending_stress_psi, q.bending_stress_psi * 4), "and 4x the stress");
  assert.ok(near(full.rate_in_lb_per_turn, q.rate_in_lb_per_turn), "the rate itself is wind-up independent");
});

test("A thicker wire raises the rate with the fourth power of diameter", () => {
  const thin = computeTorsionSpringRate({ wire_diameter_in: 0.125, mean_coil_diameter_in: 1.5, active_coils: 30, deflection_deg: 90, material: "music-wire" });
  const thick = computeTorsionSpringRate({ wire_diameter_in: 0.25, mean_coil_diameter_in: 1.5, active_coils: 30, deflection_deg: 90, material: "music-wire" });
  assert.ok(near(thick.rate_in_lb_per_turn / thin.rate_in_lb_per_turn, Math.pow(0.25 / 0.125, 4)), "2x wire -> 16x rate");
});

test("Guards: coil not above wire, non-positive coils, and a negative wind-up are refused", () => {
  assert.ok(computeTorsionSpringRate({ wire_diameter_in: 1.5, mean_coil_diameter_in: 1.5, active_coils: 30, deflection_deg: 90 }).error, "D = d refused");
  assert.ok(computeTorsionSpringRate({ wire_diameter_in: 0.1875, mean_coil_diameter_in: 1.5, active_coils: 0, deflection_deg: 90 }).error, "zero coils refused");
  assert.ok(computeTorsionSpringRate({ wire_diameter_in: 0.1875, mean_coil_diameter_in: 1.5, active_coils: 30, deflection_deg: -10 }).error, "negative wind-up refused");
});
