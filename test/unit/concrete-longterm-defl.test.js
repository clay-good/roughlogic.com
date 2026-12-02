// ACI 318-19 additional long-term deflection: value-pin (calc-concrete.js).
//
// computeConcreteLongtermDefl is ACI 318-19 24.2.4.1.1:
// lambda = xi/(1 + 50*rho'), additional = lambda*immediate, total = immediate +
// additional, with the time factor xi from Table 24.2.4.1.3 (1.0 at 3 mo, 1.2 at
// 6, 1.4 at 12, 2.0 at 60+), log-time interpolated between table points. Only
// the generic bounds sweeps drove it; no test pinned the values. These are the
// ACI 24.2.4.1 provisions, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteLongtermDefl } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5-year example (xi=2.0, no compression steel): lambda=2.0, total = 3x immediate", () => {
  const r = computeConcreteLongtermDefl({ immediate_defl_in: 0.4, duration_months: 60, comp_steel_ratio: 0 });
  assert.ok(near(r.xi, 2.0), "xi = 2.0 at 60+ months");
  assert.ok(near(r.lambda, 2.0 / (1 + 0)), "lambda = xi/(1+50*0) = 2.0");
  assert.ok(near(r.additional_defl_in, 0.8), "additional = 2.0 * 0.4 = 0.8 in");
  assert.ok(near(r.total_defl_in, 1.2), "total = 0.4 + 0.8 = 1.2 in");
});

test("The Table 24.2.4.1.3 time factors at the tabulated ages", () => {
  assert.ok(near(computeConcreteLongtermDefl({ immediate_defl_in: 1, duration_months: 3 }).xi, 1.0), "3 mo -> 1.0");
  assert.ok(near(computeConcreteLongtermDefl({ immediate_defl_in: 1, duration_months: 6 }).xi, 1.2), "6 mo -> 1.2");
  assert.ok(near(computeConcreteLongtermDefl({ immediate_defl_in: 1, duration_months: 12 }).xi, 1.4), "12 mo -> 1.4");
  assert.ok(near(computeConcreteLongtermDefl({ immediate_defl_in: 1, duration_months: 120 }).xi, 2.0), "120 mo -> 2.0");
});

test("xi is interpolated on log-time between table points", () => {
  const r = computeConcreteLongtermDefl({ immediate_defl_in: 1, duration_months: 24 });
  // between 12 (1.4) and 60 (2.0): 1.4 + 0.6 * ln(24/12)/ln(60/12)
  const xi = 1.4 + 0.6 * Math.log(24 / 12) / Math.log(60 / 12);
  assert.ok(near(r.xi, xi), "log interpolation");
  assert.ok(Math.abs(r.xi - 1.658) < 0.001, `xi ~1.658 at 24 mo, got ${r.xi}`);
});

test("Compression steel reduces creep via 1/(1 + 50 rho')", () => {
  const r = computeConcreteLongtermDefl({ immediate_defl_in: 0.4, duration_months: 60, comp_steel_ratio: 0.02 });
  // lambda = 2.0 / (1 + 50*0.02) = 2.0/2.0 = 1.0
  assert.ok(near(r.lambda, 2.0 / (1 + 50 * 0.02)), "lambda = xi/(1+50 rho')");
  assert.ok(near(r.lambda, 1.0), "rho'=0.02 halves lambda to 1.0");
  assert.ok(near(r.additional_defl_in, 0.4), "additional halved to 0.4 in");
});

test("Below 3 months the 3-month factor is kept", () => {
  const r = computeConcreteLongtermDefl({ immediate_defl_in: 1, duration_months: 1 });
  assert.ok(near(r.xi, 1.0), "xi floored at the 3-month 1.0");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteLongtermDefl({ immediate_defl_in: -1, duration_months: 60 }).error, "immediate < 0");
  assert.ok(computeConcreteLongtermDefl({ immediate_defl_in: 0.4, duration_months: 0 }).error, "duration <= 0");
  assert.ok(computeConcreteLongtermDefl({ immediate_defl_in: 0.4, duration_months: 60, comp_steel_ratio: -0.01 }).error, "rho' < 0");
  assert.ok(computeConcreteLongtermDefl({ immediate_defl_in: 0.4, duration_months: 60, comp_steel_ratio: 0.1 }).error, "rho' > 0.08");
});
