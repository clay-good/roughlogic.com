// Steam boiler surface blowdown: value-pin (calc-steampressure.js).
//
// computeSteamBoilerBlowdown: a TDS mass balance. Steam leaves TDS-free, so the feedwater solids all leave in
//   the blowdown at the boiler-water limit. Cycles of concentration CoC = boiler-water TDS / feedwater TDS;
//   blowdown rate = steam x feedwater TDS / (boiler-water limit - feedwater TDS); as a share of feedwater it is
//   1/CoC. Expected values authored from the mass balance, not read from the code. Only the generic sweeps drove
//   it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteamBoilerBlowdown as compute } from "../../calc-steampressure.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 lb/hr, 100 ppm feedwater, 3,500 ppm boiler-water limit", () => {
  const r = compute({ steam_rate_lb_hr: 10000, feedwater_tds_ppm: 100, max_boiler_tds_ppm: 3500 });
  assert.ok(near(r.cycles_of_concentration, 3500 / 100), "CoC = 35");
  assert.ok(near(r.blowdown_rate_lb_hr, 10000 * 100 / (3500 - 100)), "~294.1 lb/hr");
  assert.ok(near(r.blowdown_pct_of_feedwater, 100 * 100 / 3500), "1/CoC = 2.857% of feedwater");
});

test("cleaner makeup raises the cycles and cuts the blowdown", () => {
  const r = compute({ steam_rate_lb_hr: 10000, feedwater_tds_ppm: 50, max_boiler_tds_ppm: 3500 });
  assert.ok(near(r.cycles_of_concentration, 3500 / 50), "CoC = 70");
  assert.ok(near(r.blowdown_rate_lb_hr, 10000 * 50 / (3500 - 50)), "~144.9 lb/hr, about half");
});
