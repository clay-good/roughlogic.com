// Sprinkler precipitation rate: value-pin (calc-agriculture.js).
//
// computeSprinklerPrecipRate: PR (in/hr) = 96.3 x zone gpm / zone area (ft^2). The 96.3 spreads 1 gpm
//   over 1 ft^2 (231 in^3/gal / 144 in^2/ft^2 x 60 min/hr). Only the generic sweeps drove it. The
//   relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSprinklerPrecipRate as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("15 gpm over 1200 ft^2 -> 96.3 x 15 / 1200 = 1.20375 in/hr", () => {
  const r = compute({ zone_gpm: 15, zone_ft2: 1200 });
  assert.ok(near(r.precip_in_hr, 96.3 * 15 / 1200), "96.3 gpm / area");
  assert.ok(near(r.precip_in_hr, 1.20375, 1e-5), "~1.20 in/hr");
});

test("1 gpm on 1 ft^2 is the 96.3 standard constant (the exact 231/144 x 60 is 96.25)", () => {
  const r = compute({ zone_gpm: 1, zone_ft2: 1 });
  assert.ok(near(r.precip_in_hr, 96.3), "the standard rounded irrigation constant");
  assert.ok(Math.abs(231 / 144 * 60 - 96.3) < 0.1, "96.3 rounds the exact 96.25 conversion");
});

test("Guards: zone flow and zone area must be positive", () => {
  assert.ok(compute({ zone_gpm: 0, zone_ft2: 1200 }).error, "zero flow refused");
  assert.ok(compute({ zone_gpm: 15, zone_ft2: 0 }).error, "zero area refused");
});
