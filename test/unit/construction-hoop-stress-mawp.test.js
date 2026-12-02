// Thin-wall MAWP (Barlow, inverse of hoop stress): value-pin (calc-construction.js).
//
// computeHoopStressMawp solves the thin-wall hoop stress sigma_h = P D / (2 t)
// for the pressure at the allowable stress: P_max = 2 t S / D (hoop-governed),
// with the longitudinal limit double (4 t S / D) because sigma_l = sigma_h / 2,
// and the thin-wall validity flag D/t >= 20. Only the generic bounds sweeps drove
// it; no test pinned the values. These are the Barlow / thin-wall equations, and
// the hoop round-trip is checked against the forward computeHoopStressThinWall,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHoopStressMawp, computeHoopStressThinWall } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { t_in: 0.25, D_in: 12, S_allow: 15000 };

test("Example cylinder: P_max = 2 t S / D, longitudinal double", () => {
  const r = computeHoopStressMawp(EX);
  assert.ok(near(r.p_max_psi, 2 * 0.25 * 15000 / 12), "P_max = 2 t S / D");
  assert.ok(near(r.p_max_psi, 625), "P_max = 625 psi");
  assert.ok(near(r.p_max_long_psi, 4 * 0.25 * 15000 / 12), "longitudinal limit = 4 t S / D");
  assert.ok(near(r.p_max_long_psi, 1250), "longitudinal = 1250 psi");
  assert.ok(near(r.p_max_long_psi, 2 * r.p_max_psi), "longitudinal pressure is double the hoop (sigma_l = sigma_h/2)");
  assert.ok(near(r.Dt, 48), "D/t = 48");
  assert.equal(r.thin_wall_ok, true, "D/t 48 >= 20, thin-wall valid");
});

test("Round-trip: the forward hoop stress at P_max equals the allowable S exactly", () => {
  // P_max is the inverse of sigma_h = P D / (2 t); feeding it forward must return S.
  const r = computeHoopStressMawp(EX);
  const fwd = computeHoopStressThinWall({ P_psi: r.p_max_psi, D_in: 12, t_in: 0.25, S_allow: 15000 });
  assert.ok(near(fwd.sigma_h_psi, 15000), "forward hoop stress at P_max = S");
  assert.ok(near(fwd.DCR, 1.0), "demand/capacity = 1.0 at the MAWP");
});

test("P_max scales linearly with t and S and inversely with D", () => {
  const base = computeHoopStressMawp(EX).p_max_psi;
  assert.ok(near(computeHoopStressMawp({ ...EX, t_in: 0.5 }).p_max_psi, 2 * base), "double t -> double P_max");
  assert.ok(near(computeHoopStressMawp({ ...EX, S_allow: 30000 }).p_max_psi, 2 * base), "double S -> double P_max");
  assert.ok(near(computeHoopStressMawp({ ...EX, D_in: 24 }).p_max_psi, base / 2), "double D -> half P_max");
});

test("The thin-wall flag trips at D/t = 20", () => {
  // D/t = 20 exactly: t = D/20 = 0.6 for D = 12
  assert.equal(computeHoopStressMawp({ t_in: 0.6, D_in: 12, S_allow: 15000 }).thin_wall_ok, true, "D/t = 20 is valid");
  // D/t = 12 (t = 1.0): thick wall
  assert.equal(computeHoopStressMawp({ t_in: 1.0, D_in: 12, S_allow: 15000 }).thin_wall_ok, false, "D/t = 12 < 20 is thick-wall");
});

test("Non-positive geometry and stress are refused", () => {
  assert.ok(computeHoopStressMawp({ ...EX, t_in: 0 }).error, "zero wall thickness refused");
  assert.ok(computeHoopStressMawp({ ...EX, D_in: 0 }).error, "zero diameter refused");
  assert.ok(computeHoopStressMawp({ ...EX, S_allow: 0 }).error, "zero allowable stress refused");
});
