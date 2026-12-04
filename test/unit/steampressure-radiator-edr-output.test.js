// Radiator EDR heat output: value-pin (calc-steampressure.js).
//
// computeRadiatorEdrOutput: EDR (Equivalent Direct Radiation, sq ft) converts to heat by a fixed Hydronics
//   Institute / I=B=R constant: 1 sq ft EDR = 240 BTU/hr on STEAM (215 F in a 70 F room), 150 BTU/hr on HOT
//   WATER (170 F avg). The gross boiler output adds a pickup allowance: net x (1 + pickup), about 0.33 for steam.
//   Expected values authored from the published constants, not read from the code. Only the generic sweeps drove
//   it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRadiatorEdrOutput as compute } from "../../calc-steampressure.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("320 sq ft EDR on steam at the 240 BTU/hr constant, 33% pickup", () => {
  const r = compute({ edr_sqft: 320, system_k: 240, pickup_factor: 0.33 });
  assert.ok(near(r.heat_output_btu_hr, 320 * 240), "EDR x 240 = 76,800 BTU/hr");
  assert.ok(near(r.gross_boiler_btu_hr, 76800 * 1.33), "net x (1 + pickup) = 102,144 BTU/hr");
});

test("the same EDR on hot water uses the 150 BTU/hr constant", () => {
  const r = compute({ edr_sqft: 320, system_k: 150, pickup_factor: 0.15 });
  assert.ok(near(r.heat_output_btu_hr, 320 * 150), "EDR x 150 = 48,000 BTU/hr");
  assert.ok(near(r.gross_boiler_btu_hr, 48000 * 1.15), "15% hot-water pickup");
});
