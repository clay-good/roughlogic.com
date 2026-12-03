// ERV total (enthalpy) recovery: value-pin (calc-hvac.js).
//
// computeErvTotalEnthalpyRecovery: Q = 4.5 x CFM x effectiveness x (h_outdoor - h_return) Btu/hr (4.5 is the
//   total-enthalpy air constant 60 x 0.075), and the air leaving the wheel is h_supply = h_outdoor -
//   effectiveness x (h_outdoor - h_return). Only the generic sweeps drove it. Both formulas are authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeErvTotalEnthalpyRecovery } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 cfm, 0.70 eff, 36 outdoor, 28 return Btu/lb -> 25,200 Btu/hr, 30.4 supply", () => {
  const r = computeErvTotalEnthalpyRecovery({ cfm: 1000, effectiveness: 0.70, h_outdoor: 36, h_return: 28 });
  assert.ok(near(r.q_total_btuh, 4.5 * 1000 * 0.70 * (36 - 28)), "Q = 4.5 x CFM x eff x (h_oa - h_ra)");
  assert.equal(r.q_total_btuh, 25200);
  assert.ok(near(r.h_supply, 36 - 0.70 * (36 - 28)), "h_supply = h_oa - eff x dH");
  assert.ok(near(r.h_supply, 30.4));
  assert.equal(r.cooling, true, "outdoor more energetic than return -> cooling recovery");
});

test("Winter (return more energetic than outdoor) is a heating recovery, negative Q", () => {
  const r = computeErvTotalEnthalpyRecovery({ cfm: 1000, effectiveness: 0.70, h_outdoor: 10, h_return: 25 });
  assert.ok(r.q_total_btuh < 0, "h_oa < h_ra gives a negative Q");
  assert.equal(r.cooling, false);
  assert.ok(near(r.h_supply, 10 - 0.70 * (10 - 25)), "the wheel pre-warms the incoming air");
});

test("Recovery scales with airflow and effectiveness", () => {
  const base = computeErvTotalEnthalpyRecovery({ cfm: 1000, effectiveness: 0.70, h_outdoor: 36, h_return: 28 });
  const more = computeErvTotalEnthalpyRecovery({ cfm: 2000, effectiveness: 0.70, h_outdoor: 36, h_return: 28 });
  const better = computeErvTotalEnthalpyRecovery({ cfm: 1000, effectiveness: 0.90, h_outdoor: 36, h_return: 28 });
  assert.ok(near(more.q_total_btuh, base.q_total_btuh * 2), "twice the airflow, twice the recovery");
  assert.ok(near(better.q_total_btuh / base.q_total_btuh, 0.90 / 0.70), "recovery tracks effectiveness");
});

test("Guards: non-positive airflow, effectiveness outside (0,1], non-finite enthalpy", () => {
  assert.ok(computeErvTotalEnthalpyRecovery({ cfm: 0, effectiveness: 0.70, h_outdoor: 36, h_return: 28 }).error, "zero airflow refused");
  assert.ok(computeErvTotalEnthalpyRecovery({ cfm: 1000, effectiveness: 1.5, h_outdoor: 36, h_return: 28 }).error, "effectiveness over 1 refused");
  assert.ok(computeErvTotalEnthalpyRecovery({ cfm: 1000, effectiveness: 0.70, h_outdoor: NaN, h_return: 28 }).error, "non-finite enthalpy refused");
});
