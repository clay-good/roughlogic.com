// Pole groundline bending moment: value-pin (calc-lineworker.js).
//
// computePoleClassGroundlineMoment: ANSI O5.1 groundline check. d = circumference/pi; section
//   modulus S = pi d^3 / 32; moment capacity = fiber stress x S; applied = sum(load x height);
//   section modulus is CUBE in diameter, so one inch of circumference is ~8% of capacity. Only the
//   generic sweeps drove it. Values authored from the bending relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePoleClassGroundlineMoment as compute } from "../../calc-lineworker.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("37.5 in groundline circumference, 8000 psi Southern Pine, 600 lb at 38 ft", () => {
  const r = compute({ groundline_circumference_in: 37.5, fiber_stress_psi: 8000, load_1_lb: 600, height_1_ft: 38, check_height_ft: 38 });
  const d = 37.5 / Math.PI;
  const S = Math.PI * d ** 3 / 32;
  assert.ok(near(r.groundline_diameter_in, d), "11.94 in diameter");
  assert.ok(near(r.section_modulus_in3, S), "167.0 cu in");
  assert.ok(near(r.moment_capacity_ftlb, 8000 * S / 12), "111,315 ft-lb");
  assert.ok(near(r.applied_moment_ftlb, 600 * 38), "22,800 ft-lb applied");
  assert.ok(near(r.utilization_pct, 22800 / (8000 * S / 12) * 100), "20.5%");
});

test("The cube law: one inch of circumference is about 8% of capacity", () => {
  const r = compute({ groundline_circumference_in: 37.5, fiber_stress_psi: 8000, load_1_lb: 600, height_1_ft: 38 });
  const cap = 8000 * Math.PI * (37.5 / Math.PI) ** 3 / 32 / 12;
  const capLess = 8000 * Math.PI * (36.5 / Math.PI) ** 3 / 32 / 12;
  assert.ok(near(r.one_inch_loss_pct, (cap - capLess) / cap * 100), "7.8% from one inch");
  assert.ok(r.one_inch_loss_pct > 7 && r.one_inch_loss_pct < 9, "roughly 8%, not 1%");
});

test("Guards: non-positive circumference, ksi mistaken for psi", () => {
  assert.ok(compute({ groundline_circumference_in: 0, load_1_lb: 600, height_1_ft: 38 }).error, "circumference positive");
  assert.ok(compute({ groundline_circumference_in: 37.5, fiber_stress_psi: 8, load_1_lb: 600, height_1_ft: 38 }).error, "psi not ksi");
});
