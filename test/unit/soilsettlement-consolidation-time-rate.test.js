// Consolidation time to a target U: value-pin (calc-soilsettlement.js).
//
// computeConsolidationTimeRate: Terzaghi 1-D. Tv = (pi/4)(U/100)^2 for U <= 60%, else
//   1.781 - 0.933 log10(100 - U); then t = Tv Hdr^2 / cv. Authored from the Terzaghi fit, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConsolidationTimeRate as compute } from "../../calc-soilsettlement.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("U 50% at cv 0.1 ft^2/day, Hdr 5 ft: parabola branch", () => {
  const r = compute({ u_percent: 50, cv_ft2_day: 0.1, hdr_ft: 5 });
  const tv = (Math.PI / 4) * 0.25;
  assert.ok(near(r.tv, tv), "(pi/4)(0.5)^2 = 0.19635");
  assert.ok(near(r.t_days, tv * 25 / 0.1), "49.09 days");
  assert.ok(near(r.t_years, (tv * 25 / 0.1) / 365.25), "0.1344 yr");
});

test("U 90%: log branch gives Tv = 0.848", () => {
  const r = compute({ u_percent: 90, cv_ft2_day: 0.1, hdr_ft: 5 });
  assert.ok(near(r.tv, 1.781 - 0.933 * Math.log10(10)), "1.781 - 0.933 = 0.848");
  assert.ok(near(r.t_days, 0.848 * 25 / 0.1), "212 days");
});

test("Guards: U out of (0,100), nonpositive Hdr", () => {
  assert.ok(compute({ u_percent: 100, cv_ft2_day: 0.1, hdr_ft: 5 }).error, "0 < U < 100");
  assert.ok(compute({ u_percent: 50, cv_ft2_day: 0.1, hdr_ft: 0 }).error, "Hdr > 0");
});
