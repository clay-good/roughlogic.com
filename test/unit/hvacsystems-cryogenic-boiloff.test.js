// Cryogenic tank boil-off: value-pin (calc-hvacsystems.js).
//
// computeCryogenicBoiloff: boil-off gal/day = V * NER/100, lb/day = gal * density, lb/hr = /24, heat leak
//   = lb/hr * latent; closed-tank hold time is proportional to the vapour-space fraction. Only the generic
//   sweeps drove it. The standard-independent pieces are authored from the evaporation rate and ideal-gas
//   proportionality, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCryogenicBoiloff as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("11,000 gal LN2 at 0.25%/day -> 27.5 gal/day and the lb/heat-leak chain", () => {
  const r = compute({ tank_volume_gal: 11000, ner_pct_per_day: 0.25, liquid_density_lb_gal: 6.75, latent_heat_btu_lb: 85.6 });
  assert.ok(near(r.boil_off_gal_day, 11000 * 0.0025), "V * NER/100 = 27.5");
  assert.ok(near(r.boil_off_lb_day, 27.5 * 6.75), "gal/day * density");
  assert.ok(near(r.boil_off_lb_hr, 27.5 * 6.75 / 24), "/ 24");
  assert.ok(near(r.heat_leak_btu_hr, (27.5 * 6.75 / 24) * 85.6), "lb/hr * latent");
});

test("Hold time is proportional to the vapour space (a fuller tank holds less)", () => {
  const r = compute({ tank_volume_gal: 11000, ner_pct_per_day: 0.25, liquid_density_lb_gal: 6.75, latent_heat_btu_lb: 85.6, vapour_space_pct: 40, alt_vapour_space_pct: 20, molecular_weight: 28, vapour_temp_r: 540, current_pressure_psig: 0, relief_pressure_psig: 50 });
  assert.ok(near(r.alt_hold_time_hr, r.hold_time_hr * (20 / 40)), "20% space holds half as long as 40%");
  assert.equal(r.fuller, true, "the 20% (fuller) tank has less margin");
});

test("Guards: non-positive volume or NER, negative molecular weight", () => {
  assert.ok(compute({ tank_volume_gal: 0, ner_pct_per_day: 0.25, liquid_density_lb_gal: 6.75 }).error, "zero volume");
  assert.ok(compute({ tank_volume_gal: 11000, ner_pct_per_day: 0, liquid_density_lb_gal: 6.75 }).error, "zero NER");
  assert.ok(compute({ tank_volume_gal: 11000, ner_pct_per_day: 0.25, liquid_density_lb_gal: 6.75, molecular_weight: -1 }).error, "negative MW");
});
