// Hydraulic pump delivered flow: value-pin (calc-mechanic.js).
//
// computeHydraulicPumpFlow is the fluid-power identity:
//   theoretical flow = displacement(in^3/rev) x rpm / 231   (231 in^3 per US gallon)
//   delivered flow   = theoretical x volumetric efficiency
//   slip             = theoretical - delivered
// Only the generic sweeps drove it. The 231 in^3/gal conversion and the efficiency
// split are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydraulicPumpFlow } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Theoretical flow = displacement x rpm / 231", () => {
  const r = computeHydraulicPumpFlow({ disp_in3: 2.0, rpm: 1800, vol_eff: 0.95 });
  assert.ok(near(r.q_theo_gpm, 2.0 * 1800 / 231), "2.0 in^3 x 1800 rpm / 231 = 15.58 gpm");
  assert.ok(near(r.q_theo_gpm, 15.584415584415584));
});

test("Delivered flow = theoretical x volumetric efficiency; slip is the balance", () => {
  const r = computeHydraulicPumpFlow({ disp_in3: 2.0, rpm: 1800, vol_eff: 0.95 });
  assert.ok(near(r.q_actual_gpm, 15.584415584415584 * 0.95), "15.58 x 0.95 = 14.81 gpm delivered");
  assert.ok(near(r.q_actual_gpm, 14.805194805194805));
  assert.ok(near(r.q_slip_gpm, r.q_theo_gpm - r.q_actual_gpm), "slip = theoretical - delivered");
  assert.ok(near(r.q_slip_gpm, 15.584415584415584 * 0.05), "slip = 5% of theoretical at 0.95 eff");
});

test("A perfect pump (eff = 1) has zero slip and theoretical = delivered", () => {
  const r = computeHydraulicPumpFlow({ disp_in3: 2.0, rpm: 1800, vol_eff: 1 });
  assert.ok(near(r.q_actual_gpm, r.q_theo_gpm), "eff 1 -> delivered = theoretical");
  assert.ok(near(r.q_slip_gpm, 0), "no slip");
});

test("Flow is linear in displacement and rpm", () => {
  const base = computeHydraulicPumpFlow({ disp_in3: 2.0, rpm: 1800, vol_eff: 0.95 });
  const dblRpm = computeHydraulicPumpFlow({ disp_in3: 2.0, rpm: 3600, vol_eff: 0.95 });
  assert.ok(near(dblRpm.q_theo_gpm, 2 * base.q_theo_gpm), "2x rpm -> 2x flow");
});

test("Bad displacement, speed, and efficiency are refused", () => {
  assert.ok(computeHydraulicPumpFlow({ disp_in3: 0, rpm: 1800 }).error, "zero displacement refused");
  assert.ok(computeHydraulicPumpFlow({ disp_in3: 2, rpm: 0 }).error, "zero rpm refused");
  assert.ok(computeHydraulicPumpFlow({ disp_in3: 2, rpm: 1800, vol_eff: 1.2 }).error, "eff over 1 refused");
  assert.ok(computeHydraulicPumpFlow({ disp_in3: 2, rpm: 1800, vol_eff: 0 }).error, "zero eff refused");
});
