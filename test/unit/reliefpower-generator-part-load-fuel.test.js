import test from "node:test";
import assert from "node:assert/strict";
import { computeGeneratorPartLoadFuel as compute } from "../../calc-reliefpower.js";

// Expected values authored from the published part-load fuel model: the
// manufacturer's four data-sheet points (gph at 1/4, 1/2, 3/4, and full load) are
// joined by straight segments and read at the actual load. Efficiency is kWh per
// gallon, and the penalty is measured against the full-load figure. Cummins Power
// Generation Technical Bulletin T-030 and NFPA 110 Section 8.4.2 both set a 30%
// minimum running load; a shortfall is the load bank to add.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("half load reads the published 1/2-load point exactly", () => {
  // Points 3,5,7,9 gph at 25,50,75,100 kW. At 50 kW the curve is exactly 5 gph.
  const r = compute({
    standby_kw: 100, rating_kw: 100,
    fuel_quarter_gph: 3, fuel_half_gph: 5, fuel_three_quarter_gph: 7, fuel_full_gph: 9,
    load_kw: 50,
  });
  assert.ok(near(r.fuel_gph, 5));
  assert.ok(near(r.kwh_per_gal, 50 / 5)); // 10 kWh/gal
  assert.ok(near(r.full_load_kwh_per_gal, 100 / 9)); // 11.111 kWh/gal
  // Penalty = 1 - (10 / 11.111) = 10%.
  assert.ok(near(r.efficiency_penalty_pct, 100 * (1 - (50 / 5) / (100 / 9))));
  assert.ok(near(r.efficiency_penalty_pct, 10));
  assert.ok(near(r.load_pct_of_standby, 50));
  assert.ok(near(r.min_load_kw, 30)); // 0.30 * 100
  assert.equal(r.meets_minimum, true);
  assert.equal(r.load_bank_kw, 0);
  assert.equal(r.extrapolated, false);
  assert.match(r.minimum_verdict, /at or above 30%/);
  assert.match(r.extrapolation_verdict, /interpolated/);
});

test("light load extrapolates below the 1/4 point and needs a load bank", () => {
  // At 20 kW the line through (25,3)-(50,5) extends back to 3 + (20-25)/25*(5-3)
  // = 3 - 0.4 = 2.6 gph, below the first published point.
  const gph = 3 + (20 - 25) / (50 - 25) * (5 - 3);
  const r = compute({
    standby_kw: 100, rating_kw: 100,
    fuel_quarter_gph: 3, fuel_half_gph: 5, fuel_three_quarter_gph: 7, fuel_full_gph: 9,
    load_kw: 20,
  });
  assert.ok(near(r.fuel_gph, gph)); // 2.6 gph
  assert.ok(near(r.fuel_gph, 2.6));
  assert.ok(near(r.kwh_per_gal, 20 / gph));
  assert.ok(near(r.load_pct_of_standby, 20));
  assert.equal(r.meets_minimum, false); // 20 kW < 30 kW
  assert.equal(r.load_bank_kw, 10); // 30 - 20
  assert.equal(r.extrapolated, true);
  assert.match(r.minimum_verdict, /BELOW 30%/);
  assert.match(r.extrapolation_verdict, /EXTRAPOLATED/);
});
