// ACI 318-19 tension development length: value-pin (calc-concrete.js).
//
// computeRcDevelopmentLength is the ACI 318-19 25.4.2.3 general equation:
// ld = (3/40)*fy*psi_t*psi_e*psi_s*psi_g / (lambda*sqrt(f'c)*((cb+Ktr)/db)) * db,
// with psi_t*psi_e capped at 1.7, the confinement term capped at 2.5, sqrt(f'c)
// capped at 100 psi, psi_g raised to its grade floor, and a 12 in minimum. Only
// the generic bounds sweeps drove it; no test pinned the values. They are the
// ACI 25.4.2 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcDevelopmentLength } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { fc: 4000, fy: 60000, db: 1.00, psi_t: 1.0, psi_e: 1.0, psi_s: 1.0, psi_g: 1.0, lambda: 1.0, conf: 2.5 };

test("ld = (3/40) fy te psi_s psi_g / (lambda sqrt(f'c) conf) * db", () => {
  const r = computeRcDevelopmentLength(base);
  assert.equal(r.te, 1.0, "te = psi_t psi_e");
  assert.equal(r.conf_eff, 2.5, "confinement capped at 2.5");
  const sqrtfc = Math.sqrt(4000);
  assert.ok(near(r.ld_in, (3 / 40) * 60000 * 1.0 * 1.0 * 1.0 / (1.0 * sqrtfc * 2.5) * 1.00), "ld formula");
  assert.ok(Math.abs(r.ld_in - 28.46) < 0.01, `~28.46 in, got ${r.ld_in}`);
  assert.ok(near(r.ld_db, r.ld_in / 1.00), "ld/db");
});

test("psi_t*psi_e caps at 1.7 and the confinement term caps at 2.5", () => {
  const r = computeRcDevelopmentLength({ ...base, psi_t: 1.3, psi_e: 1.5, conf: 4.0 });
  assert.ok(near(r.te, 1.7), "1.95 product capped at 1.7");
  assert.ok(near(r.conf_eff, 2.5), "confinement capped at 2.5");
});

test("psi_g is raised to its grade floor (1.15 Grade 80, 1.3 Grade 100)", () => {
  const g80 = computeRcDevelopmentLength({ ...base, fy: 80000 });
  assert.ok(near(g80.psi_g_used, 1.15), "Grade 80 -> 1.15");
  const g100 = computeRcDevelopmentLength({ ...base, fy: 100000 });
  assert.ok(near(g100.psi_g_used, 1.3), "Grade 100 -> 1.3");
  // the longer psi_g lengthens ld proportionally vs the raw fy ratio
  assert.ok(g80.ld_in > computeRcDevelopmentLength(base).ld_in, "Grade 80 ld is longer");
});

test("sqrt(f'c) caps at 100 psi; a small bar is held to the 12 in minimum", () => {
  const strong = computeRcDevelopmentLength({ ...base, fc: 12000 });
  assert.ok(near(strong.ld_in, (3 / 40) * 60000 / (100 * 2.5) * 1.00), "sqrt(f'c) at 100");
  const tiny = computeRcDevelopmentLength({ ...base, db: 0.25 });
  assert.equal(tiny.ld_in, 12, "12 in floor");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeRcDevelopmentLength({ ...base, db: 0 }).error, "db <= 0");
  assert.ok(computeRcDevelopmentLength({ ...base, psi_t: 0.9 }).error, "psi_t < 1");
  assert.ok(computeRcDevelopmentLength({ ...base, psi_s: 0.5 }).error, "psi_s < 0.8");
  assert.ok(computeRcDevelopmentLength({ ...base, lambda: 1.5 }).error, "lambda > 1");
});
