// Minimum inside bend radius from ductility: value-pin (calc-fab.js).
//
// computeMinBendRadius: R/T = 50 / %elongation - 1; R_min = thickness x R/T (published forming-limit
//   screen, elongation the total percent in 2 in). Only the generic sweeps drove it. The relation is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMinBendRadius as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("A36-like 0.25 in at 20% elongation -> R/T 1.5, R_min 0.375 in", () => {
  const r = compute({ thickness_in: 0.25, elongation_pct: 20 });
  assert.ok(near(r.r_over_t, 50 / 20 - 1), "50/elong - 1 = 1.5");
  assert.ok(near(r.r_min_in, 0.25 * 1.5), "thickness x R/T = 0.375 in");
});

test("Higher elongation (more ductile) allows a tighter radius", () => {
  const ductile = compute({ thickness_in: 0.25, elongation_pct: 25 });
  assert.ok(near(ductile.r_over_t, 50 / 25 - 1), "R/T = 1.0 at 25%");
  assert.ok(ductile.r_min_in < 0.375, "tighter than the 20% case");
});

test("Guards: non-positive thickness, elongation out of (0,50]", () => {
  assert.ok(compute({ thickness_in: 0, elongation_pct: 20 }).error, "zero thickness refused");
  assert.ok(compute({ thickness_in: 0.25, elongation_pct: 0 }).error, "zero elongation refused");
  assert.ok(compute({ thickness_in: 0.25, elongation_pct: 60 }).error, "elongation > 50 refused");
});
