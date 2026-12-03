// Filter area for a target loading rate: value-pin (calc-water.js).
//
// computeFilterAreaForLoading: a filter's required surface area = flow / hydraulic loading rate, and
//   the backwash flow = backwash rate x that area; a rapid sand filter runs 2-5 gpm/ft^2, high-rate
//   5-8. Only the generic sweeps drove it. The area ratio, the backwash product, and the loading
//   bands are authored here from the filtration relation, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFilterAreaForLoading } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("800 gpm at 4 gpm/ft^2 -> 200 ft^2; 15 gpm/ft^2 backwash -> 3,000 gpm", () => {
  const r = computeFilterAreaForLoading({ flow_gpm: 800, target_loading_gpm_ft2: 4, backwash_rate_gpm_ft2: 15 });
  assert.ok(near(r.required_area_ft2, 200), "800 / 4");
  assert.ok(near(r.backwash_gpm, 3000), "15 x 200");
  assert.ok(/rapid sand/.test(r.category), "4 gpm/ft^2 is in the rapid-sand band");
});

test("Loading bands: high-rate above 5, below-typical under 2", () => {
  const high = computeFilterAreaForLoading({ flow_gpm: 700, target_loading_gpm_ft2: 7, backwash_rate_gpm_ft2: 15 });
  assert.ok(/high-rate/.test(high.category), "7 gpm/ft^2");
  const low = computeFilterAreaForLoading({ flow_gpm: 150, target_loading_gpm_ft2: 1.5, backwash_rate_gpm_ft2: 15 });
  assert.ok(/below typical/.test(low.category), "1.5 gpm/ft^2");
});

test("Guards: non-positive flow, loading, backwash rate", () => {
  assert.ok(computeFilterAreaForLoading({ flow_gpm: 0, target_loading_gpm_ft2: 4 }).error, "zero flow refused");
  assert.ok(computeFilterAreaForLoading({ flow_gpm: 800, target_loading_gpm_ft2: 0 }).error, "zero loading refused");
  assert.ok(computeFilterAreaForLoading({ flow_gpm: 800, target_loading_gpm_ft2: 4, backwash_rate_gpm_ft2: 0 }).error, "zero backwash rate refused");
});
