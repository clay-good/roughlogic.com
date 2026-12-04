// Septic pump-out interval: value-pin (calc-septic.js).
//
// computeSepticPumpoutInterval: allowed sludge/scum = tank x fill fraction; annual accumulation
//   = people x gal/person/yr; years = allowed / annual. Authored from the accumulation
//   arithmetic, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSepticPumpoutInterval as compute } from "../../calc-septic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 gal tank, 4 people, 30 gal/person/yr, 1/3 fill -> 2.75 yr", () => {
  const r = compute({ tank_gal: 1000, people: 4, accum_gal_pp_yr: 30, fill_fraction: 0.33 });
  assert.ok(near(r.allowed_gal, 1000 * 0.33), "tank x fill = 330 gal");
  assert.ok(near(r.annual_accum_gal, 4 * 30), "people x rate = 120 gal/yr");
  assert.ok(near(r.years, 330 / 120), "allowed / annual = 2.75 yr");
});

test("a fill fraction at or above 1 is rejected", () => {
  const r = compute({ tank_gal: 1000, people: 4, accum_gal_pp_yr: 30, fill_fraction: 1 });
  assert.ok(r.error, "fill fraction must be between 0 and 1");
});
