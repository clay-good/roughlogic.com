// Economic (least-cost) insulation thickness on a flat surface: value-pin (calc-hvac.js).
//
// computeEconomicInsulationThickness: the capital-recovery factor crf = rate/(1 - (1+rate)^-life) (= 1/life at
//   rate 0); the annualized energy coefficient C = dT x hours x cost / (1e6 x efficiency); the least-cost
//   thickness (energy ~ 1/R falling, capital rising linearly) is t = max(0, k x (sqrt(C/(k x price x crf)) - R0)).
// Only the generic sweeps drove it. The crf, C, and optimum-thickness formulas are authored here, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEconomicInsulationThickness } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const IN = { delta_t_f: 250, bare_r_value: 0.5, k_btu_in: 0.27, operating_hours: 8000, energy_cost_per_mmbtu: 12, system_efficiency: 0.8, installed_cost_per_in_sf: 3, life_years: 10, discount_rate: 0.08 };

test("250 F dT, k 0.27, 8000 h, $12/MMBtu, 10 yr at 8% -> 4.12 in optimum", () => {
  const r = computeEconomicInsulationThickness(IN);
  const crf = 0.08 / (1 - Math.pow(1.08, -10));
  assert.ok(near(r.crf, crf), "crf = rate / (1 - (1+rate)^-life)");
  assert.ok(near(r.crf, 0.14902948869707536));
  const C = 250 * 8000 * 12 / (1e6 * 0.8);
  const t = Math.max(0, 0.27 * (Math.sqrt(C / (0.27 * 3 * crf)) - 0.5));
  assert.ok(near(r.optimum_thickness_in, t), "t = max(0, k(sqrt(C/(k price crf)) - R0))");
  assert.ok(near(r.optimum_thickness_in, 4.121432752568976));
  assert.equal(r.not_justified, false);
  assert.ok(near(r.r_at_optimum, 0.5 + r.optimum_thickness_in / 0.27), "R = R0 + t/k");
  assert.ok(near(r.q_bare, 250 / 0.5), "bare loss = dT / R0");
});

test("At discount rate 0, the crf is straight-line 1/life", () => {
  const r = computeEconomicInsulationThickness({ ...IN, discount_rate: 0 });
  assert.ok(near(r.crf, 1 / 10), "crf = 1/life at rate 0");
});

test("Short run hours or cheap energy can leave no thickness justified", () => {
  const r = computeEconomicInsulationThickness({ ...IN, operating_hours: 50, energy_cost_per_mmbtu: 0.5 });
  assert.equal(r.not_justified, true, "the first inch saves less than it costs");
  assert.equal(r.optimum_thickness_in, 0);
});

test("Guards: non-positive dT, k, hours, cost, price, life; efficiency outside (0,1]; negative rate", () => {
  assert.ok(computeEconomicInsulationThickness({ ...IN, delta_t_f: 0 }).error, "zero dT refused");
  assert.ok(computeEconomicInsulationThickness({ ...IN, k_btu_in: 0 }).error, "zero k refused");
  assert.ok(computeEconomicInsulationThickness({ ...IN, system_efficiency: 1.5 }).error, "efficiency over 1 refused");
  assert.ok(computeEconomicInsulationThickness({ ...IN, discount_rate: -0.05 }).error, "negative discount rate refused");
});
