// ASCE 7-22 Ch. 8 rain load and IPC design flow: value-pin (calc-construction.js).
//
// computeRainLoadPonding returns the rain load R = 5.2*(ds + dh + dp) (Eq. 8.2-1,
// 5.2 psf per inch of water) and the optional IPC roof-drainage design flow
// Q = 0.0104*area*rainfall. Only the generic bounds sweeps drove it; no test
// pinned the values. These relations are from ASCE 7 and the IPC, not read from
// the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRainLoadPonding } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("R = 5.2*(ds + dh + dp); example = 15.6 psf", () => {
  const r = computeRainLoadPonding({ static_head_in: 2, hydraulic_head_in: 1, ponding_head_in: 0, roof_area_ft2: 2000, rainfall_in_hr: 3 });
  assert.ok(near(r.rain_load_psf, 5.2 * (2 + 1 + 0)), "R = 5.2*3 = 15.6 psf");
});

test("The 5.2 psf-per-inch constant: 1 in of water = 5.2 psf", () => {
  const r = computeRainLoadPonding({ static_head_in: 1, hydraulic_head_in: 0, ponding_head_in: 0 });
  assert.ok(near(r.rain_load_psf, 5.2), "one inch of head = 5.2 psf");
});

test("The ASCE 7-22 ponding head dp adds to the load", () => {
  const rigid = computeRainLoadPonding({ static_head_in: 2, hydraulic_head_in: 1, ponding_head_in: 0 });
  const flexible = computeRainLoadPonding({ static_head_in: 2, hydraulic_head_in: 1, ponding_head_in: 1.5 });
  assert.ok(near(flexible.rain_load_psf, 5.2 * (2 + 1 + 1.5)), "dp enters the sum");
  assert.ok(near(flexible.rain_load_psf - rigid.rain_load_psf, 5.2 * 1.5), "dp adds 5.2 psf per inch");
});

test("The IPC design flow Q = 0.0104*area*rainfall; example = 62.4 gpm", () => {
  const r = computeRainLoadPonding({ static_head_in: 2, hydraulic_head_in: 1, roof_area_ft2: 2000, rainfall_in_hr: 3 });
  assert.ok(near(r.design_flow_gpm, 0.0104 * 2000 * 3), "Q = 62.4 gpm");
  // Linear in both area and rainfall.
  const dbl = computeRainLoadPonding({ static_head_in: 2, hydraulic_head_in: 1, roof_area_ft2: 4000, rainfall_in_hr: 3 });
  assert.ok(near(dbl.design_flow_gpm, 2 * r.design_flow_gpm), "doubling area doubles Q");
});

test("The design flow is null until both area and rainfall are entered", () => {
  assert.equal(computeRainLoadPonding({ static_head_in: 2, hydraulic_head_in: 1 }).design_flow_gpm, null, "no area/rainfall -> null");
  assert.equal(computeRainLoadPonding({ static_head_in: 2, hydraulic_head_in: 1, roof_area_ft2: 2000 }).design_flow_gpm, null, "area only -> null");
  assert.equal(computeRainLoadPonding({ static_head_in: 2, hydraulic_head_in: 1, rainfall_in_hr: 3 }).design_flow_gpm, null, "rainfall only -> null");
});

test("Negative heads, area, and rainfall are refused", () => {
  assert.ok(computeRainLoadPonding({ static_head_in: -1, hydraulic_head_in: 1 }).error, "negative static head refused");
  assert.ok(computeRainLoadPonding({ static_head_in: 2, hydraulic_head_in: -1 }).error, "negative hydraulic head refused");
  assert.ok(computeRainLoadPonding({ static_head_in: 2, hydraulic_head_in: 1, roof_area_ft2: -1 }).error, "negative area refused");
  assert.ok(computeRainLoadPonding({ static_head_in: 2, hydraulic_head_in: 1, rainfall_in_hr: -1 }).error, "negative rainfall refused");
});
