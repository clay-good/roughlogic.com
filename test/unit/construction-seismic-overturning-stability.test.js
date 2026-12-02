// ASCE 7 §12.13.4 / §2.3-2.4 seismic overturning stability: value-pin
// (calc-construction.js).
//
// computeSeismicOverturningStability checks the resisting moment against the
// seismic overturning demand. The dead load available to resist is not D: the
// vertical acceleration Ev = 0.2*SDS*D acts upward, so the resisting gravity
// coefficient is 0.9 - 0.2*SDS (LRFD combination 7) or, under ASD, 0.6 - 0.7*0.2*SDS
// with the 0.7 seismic factor also scaling the demand. The §12.13.4 soil-interface
// reduction is 0.75 (ELF) or 0.9 (modal). Only the generic bounds sweeps drove it;
// no test pinned the values. These relations are from ASCE 7, not read from the
// calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSeismicOverturningStability } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("LRFD: resisting coefficient is 0.9 - 0.2*SDS (Ev upward)", () => {
  // SDS=1.0, D=100, B=20, M0=200, no reduction.
  const r = computeSeismicOverturningStability({ overturning_moment_kipft: 200, dead_load_kip: 100, footprint_width_ft: 20, sds: 1.0, design_method: "lrfd", apply_soil_reduction: "no" });
  assert.ok(near(r.w_eff_kip, (0.9 - 0.2 * 1.0) * 100), "w_eff = 0.7*D = 70 kips");
  assert.ok(near(r.arm_ft, 20 / 2), "arm = B/2 = 10 ft");
  assert.ok(near(r.m_resist_kipft, 70 * 10), "resisting moment = 700 kip-ft");
  assert.ok(near(r.m_demand_kipft, 200), "demand = M0 (no ASD factor, no reduction)");
  assert.ok(near(r.ratio, 700 / 200), "ratio = 3.5");
  assert.equal(r.passes, true, "3.5 >= 1.0");
});

test("ASD pairs 0.6D with 0.7E and the 0.7 also scales the demand", () => {
  const r = computeSeismicOverturningStability({ overturning_moment_kipft: 200, dead_load_kip: 100, footprint_width_ft: 20, sds: 1.0, design_method: "asd", apply_soil_reduction: "no" });
  // dead_coeff = 0.6 - 0.7*0.2*1.0 = 0.46.
  assert.ok(near(r.w_eff_kip, (0.6 - 0.7 * 0.2 * 1.0) * 100), "w_eff = 0.46*D = 46 kips");
  assert.ok(near(r.m_resist_kipft, 46 * 10), "resisting = 460 kip-ft");
  assert.ok(near(r.m_demand_kipft, 200 * 0.7), "demand = 0.7*M0 = 140 kip-ft");
  assert.ok(near(r.ratio, 460 / 140), "ratio = 3.286");
});

test("Ev = 0.2*SDS rises with SDS, shrinking the resisting dead load", () => {
  // LRFD, SDS=2.0: dead_coeff = 0.9 - 0.4 = 0.5.
  const r = computeSeismicOverturningStability({ overturning_moment_kipft: 200, dead_load_kip: 100, footprint_width_ft: 20, sds: 2.0, design_method: "lrfd", apply_soil_reduction: "no" });
  assert.ok(near(r.w_eff_kip, (0.9 - 0.2 * 2.0) * 100), "w_eff = 0.5*D = 50 kips at SDS 2.0");
});

test("The §12.13.4 soil-interface reduction is 0.75 (ELF) or 0.9 (modal)", () => {
  const base = { overturning_moment_kipft: 200, dead_load_kip: 100, footprint_width_ft: 20, sds: 1.0, design_method: "lrfd" };
  const none = computeSeismicOverturningStability({ ...base, apply_soil_reduction: "no" });
  const elf = computeSeismicOverturningStability({ ...base, apply_soil_reduction: "yes" });
  const modal = computeSeismicOverturningStability({ ...base, apply_soil_reduction: "modal" });
  assert.ok(near(elf.m_demand_kipft, 200 * 0.75), "ELF reduction 25% -> 150 kip-ft");
  assert.ok(near(modal.m_demand_kipft, 200 * 0.9), "modal reduction 10% -> 180 kip-ft");
  assert.ok(near(none.m_demand_kipft, 200), "no reduction -> 200 kip-ft");
});

test("A direct lever arm overrides B/2; the pass/fail tracks the required ratio", () => {
  const r = computeSeismicOverturningStability({ overturning_moment_kipft: 200, dead_load_kip: 100, arm_override_ft: 4, sds: 1.0, design_method: "lrfd", apply_soil_reduction: "no" });
  assert.ok(near(r.arm_ft, 4), "entered arm used");
  assert.ok(near(r.m_resist_kipft, 70 * 4), "resisting = 280 kip-ft");
  assert.ok(near(r.ratio, 280 / 200), "ratio = 1.4");
  assert.equal(r.passes, true, "1.4 >= 1.0");
  // Demand a 1.5 ratio: 1.4 now fails.
  const strict = computeSeismicOverturningStability({ overturning_moment_kipft: 200, dead_load_kip: 100, arm_override_ft: 4, sds: 1.0, design_method: "lrfd", apply_soil_reduction: "no", required_ratio: 1.5 });
  assert.equal(strict.passes, false, "1.4 < 1.5 -> fails");
});

test("Kern is B/6 and uplift is checked against B/2", () => {
  // w_eff=70, m_demand=200 -> e = 200/70 = 2.857 ft; B=20 -> kern 3.333, half 10.
  const r = computeSeismicOverturningStability({ overturning_moment_kipft: 200, dead_load_kip: 100, footprint_width_ft: 20, sds: 1.0, design_method: "lrfd", apply_soil_reduction: "no" });
  assert.ok(near(r.eccentricity_ft, 200 / 70), "e = M_demand/w_eff = 2.857 ft");
  assert.ok(near(r.kern_ft, 20 / 6), "kern = B/6 = 3.333 ft");
  assert.equal(r.in_kern, true, "2.857 <= 3.333 -> within the kern");
  assert.equal(r.uplift, false, "2.857 <= 10 -> no uplift");
});

test("Bad method, bad reduction, and non-positive inputs are refused", () => {
  assert.ok(computeSeismicOverturningStability({ overturning_moment_kipft: 200, dead_load_kip: 100, footprint_width_ft: 20, design_method: "strength" }).error, "bad method refused");
  assert.ok(computeSeismicOverturningStability({ overturning_moment_kipft: 200, dead_load_kip: 100, footprint_width_ft: 20, apply_soil_reduction: "maybe" }).error, "bad reduction refused");
  assert.ok(computeSeismicOverturningStability({ overturning_moment_kipft: 0, dead_load_kip: 100, footprint_width_ft: 20 }).error, "zero M0 refused");
  assert.ok(computeSeismicOverturningStability({ overturning_moment_kipft: 200, dead_load_kip: 100, footprint_width_ft: 0 }).error, "no width or arm refused");
  assert.ok(computeSeismicOverturningStability({ overturning_moment_kipft: 200, dead_load_kip: 100, footprint_width_ft: 20, sds: 4 }).error, "SDS over 3 refused");
});
