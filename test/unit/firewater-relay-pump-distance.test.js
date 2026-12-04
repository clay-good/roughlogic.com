// Relay pumping maximum distance (IFSTA): value-pin (calc-firewater.js).
//
// computeRelayPumpDistance: budget = max_discharge - intake_residual - 0.434 elevation;
//   FL_per_100 = C (Q/100)^2; distance = budget / FL_per_100 x 100. Only the generic sweeps drove it.
//   Values authored from the IFSTA relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRelayPumpDistance as compute } from "../../calc-firewater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("800 gpm, C 0.08, 200 psi discharge, 20 psi intake, 10 ft lift", () => {
  const r = compute({ target_flow_gpm: 800, hose_coefficient: 0.08, max_discharge_psi: 200, intake_residual_psi: 20, elevation_ft: 10 });
  assert.ok(near(r.budget_psi, 200 - 20 - 0.434 * 10), "usable budget 175.66 psi");
  assert.ok(near(r.fl_per_100_psi, 0.08 * Math.pow(800 / 100, 2)), "FL 5.12 psi/100 ft");
  assert.ok(near(r.max_distance_ft, (200 - 20 - 0.434 * 10) / (0.08 * 64) * 100), "spacing 3431 ft");
});

test("Distance falls with the square of flow", () => {
  const a = compute({ target_flow_gpm: 500, hose_coefficient: 0.08, max_discharge_psi: 200, intake_residual_psi: 20, elevation_ft: 0 });
  const b = compute({ target_flow_gpm: 1000, hose_coefficient: 0.08, max_discharge_psi: 200, intake_residual_psi: 20, elevation_ft: 0 });
  assert.ok(near(a.max_distance_ft / b.max_distance_ft, 4), "doubling flow quarters the spacing");
});

test("Guards: no pressure budget, non-positive flow", () => {
  assert.ok(compute({ target_flow_gpm: 800, hose_coefficient: 0.08, max_discharge_psi: 25, intake_residual_psi: 20, elevation_ft: 50 }).error, "lift+intake exceed discharge");
  assert.ok(compute({ target_flow_gpm: 0, hose_coefficient: 0.08, max_discharge_psi: 200 }).error, "zero flow");
});
