// Conductor creep elongation: value-pin (calc-lineworker.js).
//
// computeConductorCreepElongation: the temperature-equivalent method. equivalent temperature rise
//   = creep strain / coefficient of thermal expansion; the design sag = w L^2 / (8 T); the new line
//   is strung as though the equivalent temperature COLDER so it settles onto the design sag once
//   creep is spent. Only the generic sweeps drove it. Values authored from the method, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConductorCreepElongation as compute } from "../../calc-lineworker.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5.0e-4 creep strain, alpha 1.06e-5/F, 600 ft span, 1.094 lb/ft at 6000 lb, 60 F", () => {
  const r = compute({ creep_strain: 0.0005, alpha_per_f: 0.0000106, span_ft: 600, area_in2: 0.7264, weight_lb_per_ft: 1.094, modulus_psi: 11200000, tension1_lb: 6000, design_temp_f: 60 });
  assert.ok(near(r.equivalent_temp_rise_f, 0.0005 / 0.0000106), "47.2 F equivalent");
  assert.ok(near(r.sag_design_ft, 1.094 * 600 * 600 / (8 * 6000)), "8.205 ft design sag");
  assert.ok(near(r.string_at_temp_f, 60 - 0.0005 / 0.0000106), "string as though 12.8 F");
});

test("Creep adds sag, and the stringing instruction sags high by that amount", () => {
  const r = compute({ creep_strain: 0.0005, alpha_per_f: 0.0000106, span_ft: 600, area_in2: 0.7264, weight_lb_per_ft: 1.094, modulus_psi: 11200000, tension1_lb: 6000, design_temp_f: 60 });
  assert.ok(r.sag_after_creep_ft > r.sag_design_ft, "sag grows once creep is spent");
  assert.ok(r.initial_stringing_sag_ft < r.sag_design_ft, "string it tighter (less sag) than design");
  assert.ok(near(r.stringing_offset_ft, r.sag_design_ft - r.initial_stringing_sag_ft), "offset is the gap");
});

test("Guards: non-positive creep strain, blank design temperature", () => {
  assert.ok(compute({ creep_strain: 0, alpha_per_f: 0.0000106, span_ft: 600, area_in2: 0.7264, weight_lb_per_ft: 1.094, modulus_psi: 11200000, tension1_lb: 6000, design_temp_f: 60 }).error, "creep strain positive");
  assert.ok(compute({ creep_strain: 0.0005, alpha_per_f: 0.0000106, span_ft: 600, area_in2: 0.7264, weight_lb_per_ft: 1.094, modulus_psi: 11200000, tension1_lb: 6000, design_temp_f: "" }).error, "design temp required");
});
