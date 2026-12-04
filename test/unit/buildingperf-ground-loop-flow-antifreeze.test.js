import { test } from "node:test";
import assert from "node:assert/strict";
import { computeGroundLoopFlowAntifreeze } from "../../calc-buildingperf.js";

// IGSHPA ground-loop flow / regime / pumping screen. Expected values authored
// from the published relations and standard unit conversions, NOT the code:
//   design flow = tons * gpm/ton
//   velocity    = (gpm / 448.831 gpm-per-cfs) / (pi/4 * (id/12)^2 ft^2)
//   Reynolds    = rho * V * D / mu,  mu = cP * 6.7197e-4 lb/ft-s
//   turbulent when Re >= 2500 (IGSHPA earth-loop criterion), laminar < 2300
//   pump bhp    = Q * H * SG / (3960 * eta)   (standard pump formula)
//   pump watts  = bhp * 745.699872,  W/ton = watts / tons
//   allowable head = benchmark(W/ton) * tons / 745.699872 * 3960 * eta / (Q * SG)
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const GPM_PER_CFS = 60 * 1728 / 231;
const CP = 6.7197e-4;

const BASE = { tons: 4, gpm_per_ton: 3, pipe_id_in: 1.075, head_ft: 40, wire_to_water_efficiency: 0.35, specific_gravity: 1.02, fluid_density_lb_ft3: 63.9, fluid_viscosity_cp: 4.7 };

test("design flow and velocity from the ACTUAL bore (12 gpm in 1.075 in -> 4.24 ft/s)", () => {
  const r = computeGroundLoopFlowAntifreeze(BASE);
  assert.equal(r.design_flow_gpm, 12);
  const area = Math.PI / 4 * (1.075 / 12) ** 2;
  const v = (12 / GPM_PER_CFS) / area;
  assert.ok(near(r.velocity_fps, v));
  assert.ok(near(r.velocity_fps, 4.24, 0.01)); // the note's "1 in SDR-11 HDPE ~ 4.2 ft/s"
});

test("Reynolds = rho V D / mu, turbulent above 2500", () => {
  const r = computeGroundLoopFlowAntifreeze(BASE);
  const re = 63.9 * r.velocity_fps * (1.075 / 12) / (4.7 * CP);
  assert.ok(near(r.reynolds, re));
  assert.ok(near(r.reynolds, 7688.37, 0.05));
  assert.equal(r.turbulent, true);
  assert.equal(r.laminar, false);
});

test("thick cold antifreeze can drop the loop laminar", () => {
  // Same loop, much higher viscosity -> Re below 2300.
  const r = computeGroundLoopFlowAntifreeze({ ...BASE, fluid_viscosity_cp: 20 });
  assert.equal(r.laminar, true);
  assert.equal(r.turbulent, false);
  assert.equal(r.regime, "LAMINAR");
});

test("pump bhp / watts / W-per-ton from the standard pump formula", () => {
  const r = computeGroundLoopFlowAntifreeze(BASE);
  const bhp = 12 * 40 * 1.02 / (3960 * 0.35);
  assert.ok(near(r.pump_bhp, bhp));
  assert.ok(near(r.pump_watts, bhp * 745.699872));
  assert.ok(near(r.watts_per_ton, bhp * 745.699872 / 4));
  assert.ok(near(r.watts_per_ton, 65.85401467012987));
  assert.equal(r.within_benchmark, true); // 66 < 100 W/ton default
});

test("allowable head inverts the W-per-ton budget", () => {
  const r = computeGroundLoopFlowAntifreeze(BASE);
  const allow = 100 * 4 / 745.699872 * 3960 * 0.35 / (12 * 1.02);
  assert.ok(near(r.allowable_head_ft, allow));
  assert.ok(near(r.allowable_head_ft, 60.74041225939599));
});

test("guards: positive tons/flow/bore and a valid efficiency", () => {
  assert.ok(computeGroundLoopFlowAntifreeze({ ...BASE, tons: 0 }).error);
  assert.ok(computeGroundLoopFlowAntifreeze({ ...BASE, pipe_id_in: 0 }).error);
  assert.ok(computeGroundLoopFlowAntifreeze({ ...BASE, wire_to_water_efficiency: 1.5 }).error);
});
