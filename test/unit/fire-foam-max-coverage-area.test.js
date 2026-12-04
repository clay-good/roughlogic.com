// Foam maximum coverage area (NFPA 11 planning): value-pin (calc-fire.js).
//
// computeFoamMaxCoverageArea: max area = concentrate / (application rate x foam percentage x duration).
//   Authored from the foam-supply balance, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFoamMaxCoverageArea as compute } from "../../calc-fire.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 gal at 0.10 gpm/ft^2, 3% foam, 15 min covers ~2222 ft^2", () => {
  const r = compute({ available_concentrate_gal: 100, application_rate_gpm_per_ft2: 0.10, foam_percentage: 3, duration_min: 15 });
  assert.ok(near(r.max_area_ft2, 100 / (0.10 * 0.03 * 15)), "2222.22 ft^2");
});

test("a leaner 1% concentrate triples the area the same load covers", () => {
  const three = compute({ available_concentrate_gal: 100, application_rate_gpm_per_ft2: 0.10, foam_percentage: 3, duration_min: 15 });
  const one = compute({ available_concentrate_gal: 100, application_rate_gpm_per_ft2: 0.10, foam_percentage: 1, duration_min: 15 });
  assert.ok(near(one.max_area_ft2, 3 * three.max_area_ft2), "1% covers 3x the 3% area");
});
