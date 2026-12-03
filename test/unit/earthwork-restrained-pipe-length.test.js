// Restrained-joint length at a bend (DIPRA / AWWA M41): value-pin (calc-earthwork.js).
//
// computeRestrainedPipeLength: thrust area = (pi/4) OD^2; resultant thrust at a bend = 2 P A
//   sin(delta/2). DIPRA resolves each leg along its own axis, so the restrained length each side =
//   SF x P x A x tan(delta/2) / unit resistance. Only the generic sweeps drove it. The thrust and the
//   per-leg tan(delta/2) resolution are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRestrainedPipeLength } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const rad = (d) => d * Math.PI / 180;

test("12 in pipe, 150 psi, 90 deg bend, 600 plf resistance, SF 1.5", () => {
  const r = computeRestrainedPipeLength({ pipe_od_in: 12, pressure_psi: 150, bend_angle_deg: 90, unit_resistance_plf: 600, safety_factor: 1.5 });
  const area = (Math.PI / 4) * 12 * 12;
  assert.ok(near(r.area_in2, area), "area = (pi/4) OD^2");
  assert.ok(near(r.thrust_lb, 2 * 150 * area * Math.sin(rad(45))), "thrust = 2 P A sin(delta/2)");
  assert.ok(near(r.length_each_side_ft, 1.5 * 150 * area * Math.tan(rad(45)) / 600), "L = SF P A tan(delta/2) / resistance");
});

test("A shallower bend pulls less and needs less restrained length", () => {
  const sharp = computeRestrainedPipeLength({ pipe_od_in: 12, pressure_psi: 150, bend_angle_deg: 90 });
  const gentle = computeRestrainedPipeLength({ pipe_od_in: 12, pressure_psi: 150, bend_angle_deg: 22.5 });
  assert.ok(gentle.length_each_side_ft < sharp.length_each_side_ft, "a gentler bend, shorter restraint");
  assert.ok(gentle.thrust_lb < sharp.thrust_lb, "and less thrust");
});

test("Length is linear in pressure and in safety factor", () => {
  const base = computeRestrainedPipeLength({ pipe_od_in: 12, pressure_psi: 150, bend_angle_deg: 90, safety_factor: 1.5 });
  const hiP = computeRestrainedPipeLength({ pipe_od_in: 12, pressure_psi: 300, bend_angle_deg: 90, safety_factor: 1.5 });
  const hiSF = computeRestrainedPipeLength({ pipe_od_in: 12, pressure_psi: 150, bend_angle_deg: 90, safety_factor: 3.0 });
  assert.ok(near(hiP.length_each_side_ft, base.length_each_side_ft * 2), "twice the pressure, twice the length");
  assert.ok(near(hiSF.length_each_side_ft, base.length_each_side_ft * 2), "twice the SF, twice the length");
});

test("Guards: non-positive OD/pressure/resistance, bend angle out of (0,90], SF under 1", () => {
  assert.ok(computeRestrainedPipeLength({ pipe_od_in: 0, pressure_psi: 150, bend_angle_deg: 90 }).error, "zero OD refused");
  assert.ok(computeRestrainedPipeLength({ pipe_od_in: 12, pressure_psi: 0, bend_angle_deg: 90 }).error, "zero pressure refused");
  assert.ok(computeRestrainedPipeLength({ pipe_od_in: 12, pressure_psi: 150, bend_angle_deg: 120 }).error, "bend over 90 refused");
  assert.ok(computeRestrainedPipeLength({ pipe_od_in: 12, pressure_psi: 150, bend_angle_deg: 90, safety_factor: 0.5 }).error, "SF under 1 refused");
});
