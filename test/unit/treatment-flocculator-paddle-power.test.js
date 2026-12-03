// Flocculator paddle power: value-pin (calc-treatment.js).
//
// computeFlocculatorPaddlePower: tip speed v = 2 pi r n / 60 (ft/s); paddle-relative v_rel = v (1 - k)
//   with slip factor k; drag power P = 0.5 Cd rho A v_rel^3 (ft-lb/s, rho = 1.937 slug/ft^3 for water);
//   watts = P x 1.35582; hp = P / 550. Only the generic sweeps drove it. The slug density, the cube on
//   relative velocity, and the unit conversions are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlocculatorPaddlePower } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("r=2 ft, 3 rpm, A=10 ft^2, Cd=1.8, slip 0.25", () => {
  const r = computeFlocculatorPaddlePower({ paddle_radius_ft: 2, wheel_rpm: 3, paddle_area_ft2: 10, drag_coeff: 1.8, slip_factor: 0.25 });
  const vtip = 2 * Math.PI * 2 * 3 / 60;
  const vrel = vtip * (1 - 0.25);
  const ftlbs = 0.5 * 1.8 * 1.937 * 10 * vrel ** 3;
  assert.ok(near(r.v_tip_fps, vtip), "tip speed = 2 pi r n / 60");
  assert.ok(near(r.power_ftlbs, ftlbs), "P = 0.5 Cd rho A v_rel^3");
  assert.ok(near(r.power_w, ftlbs * 1.35582), "watts = ft-lb/s x 1.35582");
  assert.ok(near(r.power_hp, ftlbs / 550), "hp = ft-lb/s / 550");
});

test("Power rises with the cube of speed: doubling rpm multiplies power by ~8", () => {
  const base = { paddle_radius_ft: 2, paddle_area_ft2: 10, drag_coeff: 1.8, slip_factor: 0.25 };
  const a = computeFlocculatorPaddlePower({ ...base, wheel_rpm: 3 });
  const b = computeFlocculatorPaddlePower({ ...base, wheel_rpm: 6 });
  assert.ok(near(b.power_ftlbs / a.power_ftlbs, 8), "cube law on tip speed");
});

test("Guards: slip must be in [0,1); non-positive geometry refused", () => {
  assert.ok(computeFlocculatorPaddlePower({ paddle_radius_ft: 2, wheel_rpm: 3, paddle_area_ft2: 10, drag_coeff: 1.8, slip_factor: 1 }).error, "slip 1 refused");
  assert.ok(computeFlocculatorPaddlePower({ paddle_radius_ft: 0, wheel_rpm: 3, paddle_area_ft2: 10, drag_coeff: 1.8, slip_factor: 0.25 }).error, "zero radius refused");
});
