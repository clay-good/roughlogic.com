// Degree of consolidation reached: value-pin (calc-soilsettlement.js).
//
// computeConsolidationDegree: inverse Terzaghi 1-D. Tv = cv t / Hdr^2; U = 100 sqrt(4 Tv/pi) for
//   Tv <= (pi/4)(0.36) (U <= 60%), else U = 100 - 10^((1.781 - Tv)/0.933). Authored from the Terzaghi
//   series fit, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConsolidationDegree as compute } from "../../calc-soilsettlement.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("cv 0.1 ft^2/day, Hdr 5 ft, t 40 d: Tv = 0.16, parabola branch", () => {
  const r = compute({ cv_ft2_day: 0.1, hdr_ft: 5, t_days: 40 });
  assert.ok(near(r.tv, 0.16), "0.1 x 40 / 25 = 0.16");
  assert.ok(near(r.u_percent, 100 * Math.sqrt(4 * 0.16 / Math.PI)), "45.14% (U <= 60 fit)");
});

test("t 100 d: Tv = 0.4, log branch", () => {
  const r = compute({ cv_ft2_day: 0.1, hdr_ft: 5, t_days: 100 });
  assert.ok(near(r.tv, 0.4), "0.1 x 100 / 25 = 0.4");
  assert.ok(near(r.u_percent, 100 - Math.pow(10, (1.781 - 0.4) / 0.933)), "69.79% (log fit)");
});

test("U never decreases across the 60% seam", () => {
  const a = compute({ cv_ft2_day: 0.1, hdr_ft: 5, t_days: 70 });
  const b = compute({ cv_ft2_day: 0.1, hdr_ft: 5, t_days: 72 });
  assert.ok(b.u_percent >= a.u_percent - 1e-9, "monotonic in time");
});

test("Guards: nonpositive cv, nonpositive time", () => {
  assert.ok(compute({ cv_ft2_day: 0, hdr_ft: 5, t_days: 40 }).error, "cv > 0");
  assert.ok(compute({ cv_ft2_day: 0.1, hdr_ft: 5, t_days: 0 }).error, "t > 0");
});
