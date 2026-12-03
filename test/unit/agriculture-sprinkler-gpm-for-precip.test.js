// Sprinkler zone gpm for a target precip rate (inverse): value-pin (calc-agriculture.js).
//
// computeSprinklerGpmForPrecip: the inverse of PR = 96.3 x gpm / area, solved for the flow,
//   gpm = target PR x zone area (ft^2) / 96.3. Only the generic sweeps drove it. The inverse is
//   authored here and round-trips the forward rate, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSprinklerGpmForPrecip as compute, computeSprinklerPrecipRate as forward } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1.5 in/hr over 1200 ft^2 -> 1.5 x 1200 / 96.3 = 18.69 gpm", () => {
  const r = compute({ target_precip_in_hr: 1.5, zone_ft2: 1200 });
  assert.ok(near(r.required_gpm, 1.5 * 1200 / 96.3), "PR x area / 96.3");
  assert.ok(near(r.required_gpm, 18.69159, 1e-4), "~18.69 gpm");
});

test("The flow round-trips: the forward precip rate at that gpm is the target", () => {
  const r = compute({ target_precip_in_hr: 1.5, zone_ft2: 1200 });
  const back = forward({ zone_gpm: r.required_gpm, zone_ft2: 1200 });
  assert.ok(near(back.precip_in_hr, 1.5), "forward PR = 1.5 in/hr");
});

test("Guards: target rate and zone area must be positive", () => {
  assert.ok(compute({ target_precip_in_hr: 0, zone_ft2: 1200 }).error, "zero target refused");
  assert.ok(compute({ target_precip_in_hr: 1.5, zone_ft2: 0 }).error, "zero area refused");
});
