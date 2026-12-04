// Lighting retrofit savings: value-pin (calc-service.js).
//
// computeLightingRetrofitSavings: kW saved = fixtures x (W_old - W_new)/1000; kWh = kW x hours; energy
//   $ = kWh x rate; demand $ = kW x $/kW-mo x 12; payback = cost / annual. Authored from the standard
//   energy-and-demand method, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLightingRetrofitSavings as compute } from "../../calc-service.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 fixtures 100W->40W, 4000 h, $0.12/kWh, $10/kW-mo, $5000 install", () => {
  const r = compute({ fixtures: 100, watts_existing: 100, watts_new: 40, annual_hours: 4000, rate_kwh: 0.12, demand_per_kw_mo: 10, install_cost: 5000 });
  assert.ok(near(r.kw_saved, 6), "100 x 60 / 1000");
  assert.ok(near(r.kwh_saved, 24000), "6 x 4000");
  assert.ok(near(r.energy_usd, 2880), "24000 x 0.12");
  assert.ok(near(r.demand_usd, 720), "6 x 10 x 12");
  assert.ok(near(r.annual_usd, 3600), "energy + demand");
  assert.ok(near(r.payback_years, 5000 / 3600), "1.39 yr");
});

test("Guards: new wattage not below existing, fractional fixture count", () => {
  assert.ok(compute({ fixtures: 100, watts_existing: 40, watts_new: 100, annual_hours: 4000, rate_kwh: 0.12 }).error, "new < existing");
  assert.ok(compute({ fixtures: 1.5, watts_existing: 100, watts_new: 40, annual_hours: 4000, rate_kwh: 0.12 }).error, "whole fixtures");
});
