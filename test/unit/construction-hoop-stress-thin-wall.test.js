// Thin-wall pressure-vessel stress: value-pin (calc-construction.js).
//
// computeHoopStressThinWall is the thin-wall vessel: hoop (circumferential)
// stress sigma_h = P*D/(2*t) and longitudinal stress sigma_l = P*D/(4*t) = half
// the hoop (which is why a cylinder splits along its length). Valid for
// D/t >= 20. Only the generic bounds sweeps drove it; no test pinned the values.
// They are the thin-wall formulas, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHoopStressThinWall } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { P_psi: 150, D_in: 12, t_in: 0.25, S_allow: 15000 };

test("Hoop stress sigma_h = P*D/(2*t); longitudinal sigma_l = P*D/(4*t) = half the hoop", () => {
  const r = computeHoopStressThinWall(base);
  assert.ok(near(r.sigma_h_psi, 150 * 12 / (2 * 0.25)), "sigma_h = PD/2t");
  assert.equal(r.sigma_h_psi, 3600, "example hoop -> 3,600 psi");
  assert.ok(near(r.sigma_l_psi, 150 * 12 / (4 * 0.25)), "sigma_l = PD/4t");
  assert.equal(r.sigma_l_psi, 1800, "example longitudinal -> 1,800 psi");
  assert.ok(near(r.sigma_l_psi, r.sigma_h_psi / 2), "longitudinal is half the hoop");
});

test("D/t and the thin-wall validity threshold at 20", () => {
  assert.equal(computeHoopStressThinWall(base).Dt, 48, "12/0.25 = 48");
  assert.equal(computeHoopStressThinWall(base).thin_wall_ok, true, "48 >= 20");
  assert.equal(computeHoopStressThinWall({ ...base, t_in: 0.6 }).thin_wall_ok, true, "D/t = 20 is valid");
  assert.equal(computeHoopStressThinWall({ ...base, t_in: 1.0 }).thin_wall_ok, false, "D/t = 12 is thick wall");
});

test("Demand/capacity is sigma_h/S, and null without an allowable stress", () => {
  assert.ok(near(computeHoopStressThinWall(base).DCR, 3600 / 15000), "DCR = sigma_h/S");
  assert.equal(computeHoopStressThinWall({ ...base, S_allow: 0 }).DCR, null, "no S -> null DCR");
});

test("Stress scales with pressure and diameter, inversely with thickness", () => {
  const b = computeHoopStressThinWall(base);
  assert.ok(near(computeHoopStressThinWall({ ...base, P_psi: 300 }).sigma_h_psi, 2 * b.sigma_h_psi), "double P -> double stress");
  assert.ok(near(computeHoopStressThinWall({ ...base, t_in: 0.5 }).sigma_h_psi, b.sigma_h_psi / 2), "double t -> half stress");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeHoopStressThinWall({ ...base, P_psi: 0 }).error, "P <= 0");
  assert.ok(computeHoopStressThinWall({ ...base, D_in: 0 }).error, "D <= 0");
  assert.ok(computeHoopStressThinWall({ ...base, t_in: 0 }).error, "t <= 0");
  assert.ok(computeHoopStressThinWall({ ...base, S_allow: -1 }).error, "S < 0");
});
