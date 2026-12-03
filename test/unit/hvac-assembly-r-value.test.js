// Parallel-path assembly R-value (ASHRAE U-average): value-pin (calc-hvac.js).
//
// computeAssemblyRValue builds the two heat-flow paths and averages the U's by framing fraction:
//   common = air_films + finish_layers + continuous_r
//   R_framing = common + stud_depth x 1.25 (softwood ~R-1.25/in); R_cavity = common + cavity_r
//   U_assembly = ff x (1/R_framing) + (1-ff) x (1/R_cavity); R_assembly = 1/U_assembly
//   the AREA-WEIGHTED R-average (the wrong method) overstates the wall.
// Only the generic sweeps drove it. The R-1.25/in stud, the parallel-path U-average, and the
// wrong-method overstatement are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAssemblyRValue } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("R-13 cavity, 2x4 studs (3.5 in), 25% framing, 0.85 films + 1.05 finish", () => {
  const r = computeAssemblyRValue({ cavity_r: 13, continuous_r: 0, stud_depth_in: 3.5, framing_factor: 0.25, air_films_r: 0.85, finish_layers_r: 1.05 });
  const common = 0.85 + 1.05 + 0;
  assert.ok(near(r.r_framing_path, common + 3.5 * 1.25), "framing path adds R-1.25/in of stud");
  assert.ok(near(r.r_framing_path, 6.275));
  assert.ok(near(r.r_cavity_path, common + 13), "cavity path adds the cavity R");
  assert.ok(near(r.r_cavity_path, 14.9));
  assert.ok(near(r.u_assembly, 0.25 / 6.275 + 0.75 / 14.9), "U-average weighted by the framing fraction");
  assert.ok(near(r.r_assembly, 1 / r.u_assembly), "R = 1/U");
  assert.ok(near(r.r_assembly, 11.089399555226093));
});

test("Averaging the R-values (the wrong method) overstates the wall by ~15%", () => {
  const r = computeAssemblyRValue({ cavity_r: 13, stud_depth_in: 3.5, framing_factor: 0.25, air_films_r: 0.85, finish_layers_r: 1.05 });
  const rAreaWeighted = 0.25 * 6.275 + 0.75 * 14.9;
  assert.ok(near(r.r_area_weighted, rAreaWeighted), "area-weighted R = ff x R_framing + (1-ff) x R_cavity");
  assert.ok(near(r.area_weighted_overstatement_pct, (rAreaWeighted / r.r_assembly - 1) * 100));
  assert.ok(near(r.area_weighted_overstatement_pct, 14.918304968047291), "the R-average overstates by ~15%");
});

test("More framing lowers the assembly R (the studs are a thermal bridge)", () => {
  const lean = computeAssemblyRValue({ cavity_r: 13, stud_depth_in: 3.5, framing_factor: 0.15 });
  const heavy = computeAssemblyRValue({ cavity_r: 13, stud_depth_in: 3.5, framing_factor: 0.35 });
  assert.ok(heavy.r_assembly < lean.r_assembly, "more framing fraction -> lower R");
});

test("Guards: negative R, non-positive stud depth, and a framing factor outside [0,1)", () => {
  assert.ok(computeAssemblyRValue({ cavity_r: -1, stud_depth_in: 3.5 }).error, "negative cavity R refused");
  assert.ok(computeAssemblyRValue({ cavity_r: 13, stud_depth_in: 0 }).error, "zero stud depth refused");
  assert.ok(computeAssemblyRValue({ cavity_r: 13, stud_depth_in: 3.5, framing_factor: 1 }).error, "framing factor of 1 refused");
});
