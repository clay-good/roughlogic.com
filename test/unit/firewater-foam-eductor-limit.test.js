// In-line foam eductor back-pressure / hose-lay limit (IFSTA): value-pin (calc-firewater.js).
//
// computeFoamEductorLimit: max back-pressure = 0.65 inlet; FL_per_100 = C (Q/100)^2; max length =
//   (max_bp - nozzle - 0.434 elev)/FL_per_100 x 100. Only the generic sweeps drove it. Values authored
//   from the eductor relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFoamEductorLimit as compute } from "../../calc-firewater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 psi inlet, 95 gpm, C 15.5, 100 psi nozzle, 30 ft lift", () => {
  const r = compute({ inlet_pressure_psi: 200, eductor_flow_gpm: 95, hose_coefficient: 15.5, nozzle_pressure_psi: 100, elevation_ft: 30 });
  assert.ok(near(r.max_back_pressure_psi, 0.65 * 200), "65% of inlet = 130 psi");
  assert.ok(near(r.fl_per_100_psi, 15.5 * Math.pow(95 / 100, 2)), "FL 13.99 psi/100 ft");
  assert.ok(near(r.max_length_ft, (130 - 100 - 0.434 * 30) / (15.5 * 0.9025) * 100), "121 ft before proportioning fails");
  assert.equal(r.proportions, true, "still drawing foam");
});

test("Nozzle plus lift already past the 65% ceiling -> no draw", () => {
  const r = compute({ inlet_pressure_psi: 150, eductor_flow_gpm: 95, hose_coefficient: 15.5, nozzle_pressure_psi: 100, elevation_ft: 40 });
  assert.equal(r.proportions, false, "back-pressure exceeds 65% of inlet");
  assert.ok(near(r.max_length_ft, 0), "zero usable lay");
});

test("Guards: blank nozzle pressure, non-positive inlet", () => {
  assert.ok(compute({ inlet_pressure_psi: 200, eductor_flow_gpm: 95, hose_coefficient: 15.5, nozzle_pressure_psi: 0 }).error, "nozzle pressure required");
  assert.ok(compute({ inlet_pressure_psi: 0, eductor_flow_gpm: 95, hose_coefficient: 15.5, nozzle_pressure_psi: 100 }).error, "zero inlet");
});
