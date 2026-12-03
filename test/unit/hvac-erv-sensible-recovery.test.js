// ERV sensible recovery (ASHRAE 84 / AHRI 1060): value-pin (calc-hvac.js).
//
// computeErvSensibleRecovery: dT = t_ra - t_oa; t_leaving = t_oa + eps x dT;
//   Q_s = 1.08 x cfm x eps x dT (1.08 sensible-air constant); Q_noerv = 1.08 x cfm x dT;
//   Q_residual = Q_noerv - Q_s.
// Only the generic sweeps drove it. The effectiveness definition and the 1.08 x cfm x eps x dT
// recovered load are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeErvSensibleRecovery } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 cfm, 10 F outdoor, 70 F return, 0.75 effectiveness -> 55 F supply, 9720 BTU/hr recovered", () => {
  const r = computeErvSensibleRecovery({ cfm: 200, t_oa_F: 10, t_ra_F: 70, eps_s: 0.75 });
  assert.equal(r.dT_F, 70 - 10, "dT = return - outdoor");
  assert.equal(r.dT_F, 60);
  assert.ok(near(r.t_leave_F, 10 + 0.75 * 60), "leaving = outdoor + eps x dT");
  assert.equal(r.t_leave_F, 55);
  assert.ok(near(r.Q_s_btuh, 1.08 * 200 * 0.75 * 60), "recovered = 1.08 x cfm x eps x dT");
  assert.equal(r.Q_s_btuh, 9720);
  assert.ok(near(r.Q_noerv_btuh, 1.08 * 200 * 60), "no-ERV load = 1.08 x cfm x dT");
  assert.equal(r.Q_noerv_btuh, 12960);
  assert.ok(near(r.Q_resid_btuh, 12960 - 9720), "residual = no-ERV - recovered");
  assert.equal(r.Q_resid_btuh, 3240);
});

test("Recovered load scales with effectiveness and with airflow", () => {
  const base = computeErvSensibleRecovery({ cfm: 200, t_oa_F: 10, t_ra_F: 70, eps_s: 0.75 });
  const better = computeErvSensibleRecovery({ cfm: 200, t_oa_F: 10, t_ra_F: 70, eps_s: 0.90 });
  const more = computeErvSensibleRecovery({ cfm: 400, t_oa_F: 10, t_ra_F: 70, eps_s: 0.75 });
  assert.ok(near(better.Q_s_btuh / base.Q_s_btuh, 0.90 / 0.75), "recovery tracks effectiveness");
  assert.ok(near(more.Q_s_btuh, base.Q_s_btuh * 2), "twice the airflow, twice the recovery");
});

test("Equal outdoor and return temperatures recover nothing (zero, not an error)", () => {
  const r = computeErvSensibleRecovery({ cfm: 200, t_oa_F: 70, t_ra_F: 70, eps_s: 0.75 });
  assert.equal(r.dT_F, 0);
  assert.equal(r.Q_s_btuh, 0);
});

test("Guards: blank temperatures, non-positive airflow, effectiveness outside [0,1]", () => {
  assert.ok(computeErvSensibleRecovery({ cfm: 200, t_oa_F: null, t_ra_F: 70, eps_s: 0.75 }).error, "blank outdoor temp refused");
  assert.ok(computeErvSensibleRecovery({ cfm: 0, t_oa_F: 10, t_ra_F: 70, eps_s: 0.75 }).error, "zero airflow refused");
  assert.ok(computeErvSensibleRecovery({ cfm: 200, t_oa_F: 10, t_ra_F: 70, eps_s: 1.5 }).error, "effectiveness over 1 refused");
});
