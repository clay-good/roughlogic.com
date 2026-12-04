// Hydrostatic DP level: value-pin (calc-instrumentation.js).
//
// computeDpLevelHydrostatic: head P = 0.433 x SG x H (0.433 psi/ft is water at ~60 F), so level
//   H = P / (0.433 x SG); span = 0.433 x SG x max_level. Authored from the hydrostatic head relation,
//   not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDpLevelHydrostatic as compute } from "../../calc-instrumentation.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4.33 psi in water (SG 1.0), 20 ft tank: 10 ft = 50% of span", () => {
  const r = compute({ measured_pressure_psi: 4.33, specific_gravity: 1.0, max_level_ft: 20 });
  assert.ok(near(r.level_ft, 4.33 / 0.433), "10.0 ft");
  assert.ok(near(r.level_in, (4.33 / 0.433) * 12), "120 in");
  assert.ok(near(r.span_psi, 0.433 * 1.0 * 20), "URV 8.66 psi");
  assert.ok(near(r.level_pct, 50), "4.33 / 8.66 = 50%");
});

test("A denser 1.2-SG fluid produces more head per foot, so the same psi is less level", () => {
  const r = compute({ measured_pressure_psi: 4.33, specific_gravity: 1.2, max_level_ft: 20 });
  assert.ok(near(r.level_ft, 4.33 / (0.433 * 1.2)), "8.33 ft");
});

test("Guards: negative pressure, nonpositive SG", () => {
  assert.ok(compute({ measured_pressure_psi: -1, specific_gravity: 1.0, max_level_ft: 20 }).error, "P >= 0");
  assert.ok(compute({ measured_pressure_psi: 4.33, specific_gravity: 0, max_level_ft: 20 }).error, "SG > 0");
});
