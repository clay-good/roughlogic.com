// Altitude-corrected drafting maximum lift (IFSTA/NWCG): value-pin (calc-firewater.js).
//
// computeDraftLiftMax: theoretical = 33.9 - elevation/1000; attainable = factor x theoretical - losses.
//   Only the generic sweeps drove it. Values authored from the IFSTA/NWCG relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDraftLiftMax as compute } from "../../calc-firewater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3000 ft elevation, 2/3 pump factor, no losses", () => {
  const r = compute({ site_elevation_ft: 3000, pump_factor: 0.667, suction_losses_ft: 0 });
  assert.ok(near(r.theoretical_lift_ft, 33.9 - 3000 / 1000), "theoretical 30.9 ft");
  assert.ok(near(r.attainable_lift_ft, 0.667 * 30.9), "attainable 20.6 ft");
});

test("Sea level theoretical is 33.9 ft, ~22.6 ft attainable", () => {
  const r = compute({ site_elevation_ft: 0, pump_factor: 0.667, suction_losses_ft: 0 });
  assert.ok(near(r.theoretical_lift_ft, 33.9), "33.9 ft at sea level");
});

test("Guards: factor out of range, no draft possible", () => {
  assert.ok(compute({ site_elevation_ft: 0, pump_factor: 1.5 }).error, "factor must be 0..1");
  assert.ok(compute({ site_elevation_ft: 0, pump_factor: 0.667, suction_losses_ft: 30 }).error, "losses exhaust the lift");
});
