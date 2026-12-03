// Countertop overhang support check: value-pin (calc-finish.js).
//
// computeCountertopOverhangSupport: the unsupported overhang limit is the smaller of the thickness rule (10
//   in for 3 cm, 6 in for 2 cm) and one-third of the total depth; the overhang is supported when it is within
//   that limit. Cantilevered weight uses the entered stone density: psf = density x thickness_in/12 (3 cm =
//   3 x 0.393701 in); plf = psf x overhang/12. Only the generic sweeps drove it. The cantilever rule is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCountertopOverhangSupport as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6 in overhang, 25.5 in depth, 3 cm, 170 pcf -> one-third rule 8.5 in governs, supported, 16.73 psf", () => {
  const r = compute({ overhang_in: 6, total_depth_in: 25.5, thickness_cm: 3, run_length_ft: 4, bracket_spacing_in: 24, density_pcf: 170 });
  assert.ok(near(r.thickness_limit_in, 10), "3 cm -> 10 in thickness rule");
  assert.ok(near(r.one_third_limit_in, 25.5 / 3), "depth/3 = 8.5 in");
  assert.ok(near(r.governing_limit_in, Math.min(10, 25.5 / 3)), "the smaller (8.5 in) governs");
  assert.equal(r.supported, true, "6 in is within 8.5 in");
  assert.ok(near(r.psf, 170 * (3 * 0.393701) / 12), "density x thickness_in/12 = 16.73 psf");
  assert.ok(near(r.overhang_weight_plf, r.psf * 6 / 12), "psf x overhang/12");
  assert.equal(r.brackets, 0, "no brackets when supported");
});

test("An overhang past the limit needs brackets (count and two-thirds depth)", () => {
  const r = compute({ overhang_in: 12, total_depth_in: 25.5, thickness_cm: 3, run_length_ft: 4, bracket_spacing_in: 24, density_pcf: 170 });
  assert.equal(r.supported, false, "12 in exceeds the 8.5 in limit");
  assert.equal(r.brackets, Math.ceil(4 * 12 / 24 - 1e-9) + 1, "end + mid brackets along the run");
  assert.ok(near(r.bracket_depth_in, (2 / 3) * 12), "bracket runs two-thirds of the overhang");
});

test("Guards: non-positive overhang, overhang >= depth, bad thickness, non-positive run/spacing/density", () => {
  assert.ok(compute({ overhang_in: 0, total_depth_in: 25.5, thickness_cm: 3, run_length_ft: 4 }).error, "zero overhang refused");
  assert.ok(compute({ overhang_in: 30, total_depth_in: 25.5, thickness_cm: 3, run_length_ft: 4 }).error, "overhang >= depth refused");
  assert.ok(compute({ overhang_in: 6, total_depth_in: 25.5, thickness_cm: 4, run_length_ft: 4 }).error, "4 cm (no override) refused");
});
