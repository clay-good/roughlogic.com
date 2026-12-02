// Rigid flange coupling torque capacity: value-pin (calc-machining.js).
//
// computeFlangeCouplingTorque is the Machinery's Handbook / Shigley rigid
// coupling: the bolts share the torque equally in single shear at the
// bolt-circle radius, T = n*(pi/4*d^2*tau)*(BCD/2). Only the generic bounds
// sweeps drove it; no test pinned the values. They are the bolt-shear formula,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlangeCouplingTorque } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { bolt_count: 6, bolt_diameter_in: 0.5, allowable_shear_psi: 10000, bolt_circle_diameter_in: 5 };

test("Per-bolt shear: area = pi/4*d^2, capacity = area*tau", () => {
  const r = computeFlangeCouplingTorque(base);
  assert.ok(near(r.shear_area_per_bolt_in2, (Math.PI / 4) * 0.5 * 0.5), "A = pi/4 d^2");
  assert.ok(near(r.shear_per_bolt_lbf, r.shear_area_per_bolt_in2 * 10000), "V = A tau");
  // pi/4 * 0.25 * 10000 ~ 1963.5 lbf per bolt.
  assert.ok(Math.abs(r.shear_per_bolt_lbf - 1963.5) < 0.5, `~1963 lbf, got ${r.shear_per_bolt_lbf}`);
});

test("Torque T = n*V*(BCD/2), and in-lb/12 -> ft-lb", () => {
  const r = computeFlangeCouplingTorque(base);
  assert.ok(near(r.bolt_circle_radius_in, 5 / 2), "R = BCD/2");
  assert.ok(near(r.torque_capacity_in_lb, 6 * r.shear_per_bolt_lbf * 2.5), "T = n V R");
  assert.ok(near(r.torque_capacity_ft_lb, r.torque_capacity_in_lb / 12), "in-lb / 12");
  // ~29,450 in-lb (~2,454 ft-lb) for the example.
  assert.ok(Math.abs(r.torque_capacity_in_lb - 29452) < 2, `~29,450 in-lb, got ${r.torque_capacity_in_lb}`);
});

test("Capacity scales with n, with d^2, and with the bolt-circle diameter", () => {
  const b = computeFlangeCouplingTorque(base);
  assert.ok(near(computeFlangeCouplingTorque({ ...base, bolt_count: 12 }).torque_capacity_in_lb, 2 * b.torque_capacity_in_lb), "double n -> double T");
  assert.ok(near(computeFlangeCouplingTorque({ ...base, bolt_diameter_in: 1.0 }).torque_capacity_in_lb, 4 * b.torque_capacity_in_lb), "double d -> 4x T");
  assert.ok(near(computeFlangeCouplingTorque({ ...base, bolt_circle_diameter_in: 10 }).torque_capacity_in_lb, 2 * b.torque_capacity_in_lb), "double BCD -> double T");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeFlangeCouplingTorque({ ...base, bolt_count: 1 }).error, "n < 2");
  assert.ok(computeFlangeCouplingTorque({ ...base, bolt_count: 6.5 }).error, "n not whole");
  assert.ok(computeFlangeCouplingTorque({ ...base, bolt_diameter_in: 0 }).error, "d <= 0");
  assert.ok(computeFlangeCouplingTorque({ ...base, allowable_shear_psi: 0 }).error, "tau <= 0");
  assert.ok(computeFlangeCouplingTorque({ ...base, bolt_circle_diameter_in: 0 }).error, "BCD <= 0");
});
