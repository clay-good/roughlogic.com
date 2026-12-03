// Stored-grain aeration fan airflow: value-pin (calc-farmproduction.js).
//
// computeGrainAerationAirflow: required cfm = rate(cfm/bu) x bushels; cooling hours = 15 / rate per
//   cooling front; mode band by rate (>=0.5 drying, >=0.1 cooling, else low-rate). Only the generic
//   sweeps drove it. The relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGrainAerationAirflow as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20000 bu at 0.15 cfm/bu -> 3000 cfm, 100 hr/front, aeration-cooling band", () => {
  const r = compute({ bin_capacity_bu: 20000, airflow_rate: 0.15 });
  assert.ok(near(r.required_cfm, 0.15 * 20000), "rate x bushels = 3000 cfm");
  assert.ok(near(r.cooling_hours, 15 / 0.15), "15 / rate = 100 hr");
  assert.equal(r.mode, "aeration cooling", "0.1 <= 0.15 < 0.5");
});

test("The mode band tracks the rate", () => {
  assert.equal(compute({ bin_capacity_bu: 20000, airflow_rate: 0.75 }).mode, "natural-air drying", ">= 0.5");
  assert.equal(compute({ bin_capacity_bu: 20000, airflow_rate: 0.05 }).mode, "low-rate aeration", "< 0.1");
});

test("Guards: non-positive capacity and rate", () => {
  assert.ok(compute({ bin_capacity_bu: 0, airflow_rate: 0.15 }).error, "zero capacity refused");
  assert.ok(compute({ bin_capacity_bu: 20000, airflow_rate: 0 }).error, "zero rate refused");
});
