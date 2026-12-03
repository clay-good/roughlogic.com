// Radiant floor heat output (EN 1264 power law): value-pin (calc-hvac.js).
//
// computeRadiantFloorOutput: q = 1.481 x (T_surface - T_room)^1.1 Btu/hr-ft^2, the US-unit form of EN 1264's
//   8.92 W/m^2 per K^1.1 (q = 8.92 x dT_K^1.1). The coefficient 1.481 is that 8.92 converted W/m^2 -> Btu/hr-ft^2
//   and K^1.1 -> F^1.1; authored here from those conversions. The q_to_surface mode inverts the power law.
//   The 85 F mean-surface comfort cap limits the output to ~29 Btu/hr-ft^2 in a 70 F room. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRadiantFloorOutput } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// EN 1264 coefficient 8.92 W/m^2 per K^1.1, converted to Btu/hr-ft^2 per F^1.1.
const W_PER_M2_TO_BTU_HR_FT2 = 3600 / 1055.05585262 * 0.09290304;
const COEF = 8.92 * W_PER_M2_TO_BTU_HR_FT2 / Math.pow(1.8, 1.1);

test("85 F surface, 70 F room -> about 29.13 Btu/hr-ft^2, at the comfort limit", () => {
  const r = computeRadiantFloorOutput({ mode: "surface_to_q", t_surface_f: 85, t_room_f: 70 });
  assert.ok(near(r.q_btuh_ft2, COEF * Math.pow(85 - 70, 1.1)), "q = 1.481 x dT^1.1");
  assert.ok(near(r.q_btuh_ft2, 29.128790960108944));
  assert.equal(r.comfort_ok, true, "85 F is at (not above) the comfort cap");
  // Sanity on the authored coefficient.
  assert.ok(Math.abs(COEF - 1.481) < 0.001, "the EN 1264 coefficient works out to about 1.481");
});

test("Output follows the 1.1 power of the surface-to-room difference", () => {
  const a = computeRadiantFloorOutput({ mode: "surface_to_q", t_surface_f: 80, t_room_f: 70 }); // dT 10
  const b = computeRadiantFloorOutput({ mode: "surface_to_q", t_surface_f: 90, t_room_f: 70 }); // dT 20
  assert.ok(near(b.q_btuh_ft2 / a.q_btuh_ft2, Math.pow(20 / 10, 1.1)), "q ratio = (dT ratio)^1.1");
  assert.equal(b.comfort_ok, false, "a 90 F mean surface is above the comfort cap");
});

test("q_to_surface inverts the power law: the surface that delivers 29.13 is 85 F", () => {
  const r = computeRadiantFloorOutput({ mode: "q_to_surface", q_target: 29.128790960108944, t_room_f: 70 });
  assert.ok(near(r.t_surface_out_f, 70 + Math.pow(29.128790960108944 / COEF, 1 / 1.1)), "inverse of q = COEF dT^1.1");
  assert.ok(near(r.t_surface_out_f, 85, 1e-3), "round-trips back to 85 F");
  assert.equal(r.comfort_ok, true);
});

test("Guards: room out of 40-95 F, surface not above room, non-positive target, bad mode", () => {
  assert.ok(computeRadiantFloorOutput({ mode: "surface_to_q", t_surface_f: 85, t_room_f: 100 }).error, "room over 95 F refused");
  assert.ok(computeRadiantFloorOutput({ mode: "surface_to_q", t_surface_f: 65, t_room_f: 70 }).error, "surface below room refused");
  assert.ok(computeRadiantFloorOutput({ mode: "q_to_surface", q_target: 0, t_room_f: 70 }).error, "zero target refused");
  assert.ok(computeRadiantFloorOutput({ mode: "bogus", t_surface_f: 85, t_room_f: 70 }).error, "bad mode refused");
});
