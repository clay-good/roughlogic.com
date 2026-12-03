// Makeup-air (MUA) tempering load (ASHRAE psychrometric sensible + latent): value-pin (calc-hvac.js).
//
// computeMuaTemperingLoad: sensible Q_s = 1.08 x CFM x |dT|, latent Q_l = 0.68 x CFM x |dW| (gr/lb),
//   total Q_t = Q_s + Q_l. Both terms are magnitudes that ADD. For a heating MUA the burner input is
//   Q_s / efficiency; a cooling MUA (target below outdoor) has no burner input (size the coil for Q_t).
//   Only the generic sweeps drove it. The 1.08/0.68 psychrometric loads are authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMuaTemperingLoad } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Heating: 2000 cfm, 10 -> 70 F, humidify 10 -> 40 gr/lb, 0.80 eff", () => {
  const r = computeMuaTemperingLoad({ cfm: 2000, t_oa_F: 10, t_target_F: 70, eta: 0.80, w_oa_gr: 10, w_target_gr: 40 });
  assert.equal(r.dT_F, 60, "dT = target - outdoor");
  assert.ok(near(r.Q_s_btuh, 1.08 * 2000 * 60), "Q_s = 1.08 x CFM x |dT|");
  assert.equal(r.Q_s_btuh, 129600);
  assert.ok(near(r.Q_l_btuh, 0.68 * 2000 * Math.abs(10 - 40)), "Q_l = 0.68 x CFM x |dW| (humidifying ADDS)");
  assert.equal(r.Q_l_btuh, 40800);
  assert.ok(near(r.Q_t_btuh, 129600 + 40800), "total = sensible + latent");
  assert.equal(r.Q_t_btuh, 170400);
  assert.ok(near(r.input_btuh, 129600 / 0.80), "burner input = sensible / efficiency");
  assert.equal(r.input_btuh, 162000);
  assert.equal(r.mode, "heating");
});

test("Cooling: 2000 cfm, 95 -> 55 F, dry 120 -> 65 gr/lb -> both loads removed, no burner input", () => {
  const r = computeMuaTemperingLoad({ cfm: 2000, t_oa_F: 95, t_target_F: 55, eta: 0.80, w_oa_gr: 120, w_target_gr: 65 });
  assert.equal(r.dT_F, -40, "signed dT is negative on a cooling unit");
  assert.ok(near(r.Q_s_btuh, 1.08 * 2000 * 40), "sensible is a magnitude (|dT|)");
  assert.equal(r.Q_s_btuh, 86400);
  assert.ok(near(r.Q_l_btuh, 0.68 * 2000 * 55), "dehumidifying latent ADDS, not cancels");
  assert.equal(r.Q_l_btuh, 74800);
  assert.equal(r.Q_t_btuh, 161200, "total coil load, not a near-zero cancellation");
  assert.equal(r.input_btuh, 0, "a cooling MUA has no burner input");
});

test("A cooling coil cannot leave the air wetter than it entered", () => {
  const r = computeMuaTemperingLoad({ cfm: 2000, t_oa_F: 95, t_target_F: 55, w_oa_gr: 65, w_target_gr: 120 });
  assert.ok(r.error, "a humid target on a cooling coil is refused");
});

test("Guards: blank temps, non-positive airflow, efficiency outside (0,1]", () => {
  assert.ok(computeMuaTemperingLoad({ cfm: 2000, t_oa_F: null, t_target_F: 70 }).error, "blank outdoor temp refused");
  assert.ok(computeMuaTemperingLoad({ cfm: 0, t_oa_F: 10, t_target_F: 70 }).error, "zero airflow refused");
  assert.ok(computeMuaTemperingLoad({ cfm: 2000, t_oa_F: 10, t_target_F: 70, eta: 1.5 }).error, "efficiency over 1 refused");
});
