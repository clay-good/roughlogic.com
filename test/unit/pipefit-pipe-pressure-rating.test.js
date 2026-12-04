// ASME B31.1 pipe pressure rating / required wall: value-pin (calc-pipefit.js).
//
// computePipePressureRating: allowable P = 2 S E W (t - A)/(D - 2 y (t - A)); required wall t = P D /
//   (2(S E W + P y)) + A, with t_avail = wall(1 - mill tol). Only the generic sweeps drove it. Values
//   authored from the B31.1 relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePipePressureRating as compute } from "../../calc-pipefit.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4.5 OD, 0.237 wall, S 17100, E 1, y 0.4, 12.5% mill tol -> allowable pressure", () => {
  const r = compute({ od_in: 4.5, wall_in: 0.237, allow_stress: 17100, joint_factor: 1, y_coeff: 0.4, mill_tol_frac: 0.125, allowance_in: 0, mode: "allowable_pressure" });
  const tAvail = 0.237 * (1 - 0.125);
  const denom = 4.5 - 2 * 0.4 * tAvail;
  assert.ok(near(r.t_avail, tAvail), "available wall after mill tolerance");
  assert.ok(near(r.p_allow, 2 * 17100 * tAvail / denom), "1636 psi");
});

test("Required-wall mode inverts the Barlow form", () => {
  const r = compute({ od_in: 4.5, allow_stress: 17100, joint_factor: 1, y_coeff: 0.4, mill_tol_frac: 0.125, allowance_in: 0, design_p: 1000, mode: "required_wall" });
  const tmin = (1000 * 4.5) / (2 * (17100 + 1000 * 0.4));
  assert.ok(near(r.t_min, tmin), "t_min 0.1286 in");
  assert.ok(near(r.t_nominal_min, tmin / (1 - 0.125)), "order wall accounts for mill tolerance");
});

test("Guards: y out of range, degenerate wall", () => {
  assert.ok(compute({ od_in: 4.5, wall_in: 0.237, allow_stress: 17100, y_coeff: 4, mode: "allowable_pressure" }).error, "y must be 0..1");
  assert.ok(compute({ od_in: 4.5, wall_in: 2.3, allow_stress: 17100, y_coeff: 0.4, mode: "allowable_pressure" }).error, "wall >= OD/2");
});
