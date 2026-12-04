// Rainwater catchment area (inverse): value-pin (calc-cross.js).
//
// computeRainwaterCatchmentArea: inverse of annual_gal = area x annual_in x 0.6233 x efficiency,
//   so area = target_gal / (annual_in x 0.6233 x efficiency). 0.6233 converts 1 in of rain over
//   1 sq ft to gallons. Only the generic sweeps drove it. Values authored from the relation, not
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRainwaterCatchmentArea as compute } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("15,895 gal/yr target, 30 in annual rain, 0.85 efficiency", () => {
  const r = compute({ target_annual_gal: 15895, annual_in: 30, efficiency: 0.85 });
  assert.ok(near(r.catchment_ft2, 15895 / (30 * 0.6233 * 0.85)), "1000 sq ft");
});

test("Area is inversely proportional to efficiency", () => {
  const a = compute({ target_annual_gal: 15895, annual_in: 30, efficiency: 0.85 });
  const b = compute({ target_annual_gal: 15895, annual_in: 30, efficiency: 0.425 });
  assert.ok(near(b.catchment_ft2, 2 * a.catchment_ft2), "half the efficiency, twice the roof");
});

test("Guards: non-positive target, efficiency over 1", () => {
  assert.ok(compute({ target_annual_gal: 0, annual_in: 30 }).error, "target positive");
  assert.ok(compute({ target_annual_gal: 15895, annual_in: 30, efficiency: 1.5 }).error, "efficiency <= 1");
});
