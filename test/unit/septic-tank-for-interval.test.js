// Septic tank size for a target pump-out interval: value-pin (calc-septic.js).
//
// computeSepticTankForInterval: annual accumulation = people x gal/person/yr; working volume =
//   years x annual; tank = working / fill fraction (the inverse of the pump-out interval).
//   Authored from the accumulation arithmetic, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSepticTankForInterval as compute } from "../../calc-septic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 yr target, 4 people, 30 gal/person/yr, 1/3 fill -> 1818 gal tank", () => {
  const r = compute({ target_years: 5, people: 4, accum_gal_pp_yr: 30, fill_fraction: 0.33 });
  assert.ok(near(r.annual_accum_gal, 4 * 30), "people x rate = 120 gal/yr");
  assert.ok(near(r.working_gal, 5 * 120), "years x annual = 600 gal");
  assert.ok(near(r.tank_gal, 600 / 0.33), "working / fill ~ 1818 gal");
});

test("inverts the pump-out interval tile", () => {
  // Sizing a tank for 2.75 yr at these loads returns the 1000 gal the interval tile started from.
  const r = compute({ target_years: 330 / 120, people: 4, accum_gal_pp_yr: 30, fill_fraction: 0.33 });
  assert.ok(near(r.tank_gal, 1000), "round-trips the 1000 gal / 2.75 yr pair");
});
