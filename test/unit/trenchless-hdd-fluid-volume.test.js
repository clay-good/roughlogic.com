// HDD drilling-fluid volume: value-pin (calc-trenchless.js).
//
// computeHddFluidVolume: hole volume = pi/4 D_ream^2 L; annular = pi/4 (D_ream^2 - D_pipe^2) L;
//   7.48052 gal/ft3; fluid required = hole gal x multiplier; bentonite = fluid/100 x rate;
//   pumping time = fluid / pump rate; returns = fluid x returns%; lost = fluid - returns.
//   Authored from the volume arithmetic, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHddFluidVolume as compute } from "../../calc-trenchless.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const GAL_PER_CUFT = 1728 / 231;

test("12 in ream over 8 in pipe, 500 ft bore, 3x fluid, 40 lb/100gal, 100 gpm, 70% returns", () => {
  const r = compute({ ream_diameter_in: 12, pipe_diameter_in: 8, bore_length_ft: 500, fluid_multiplier: 3, bentonite_lb_per_100gal: 40, pump_rate_gpm: 100, returns_fraction_pct: 70 });
  const holeCuft = Math.PI / 4 * 1 * 1 * 500;
  const holeGal = holeCuft * GAL_PER_CUFT;
  assert.ok(near(r.hole_volume_cuft, holeCuft), "pi/4 D^2 L ~ 392.7 ft3");
  assert.ok(near(r.annular_volume_cuft, Math.PI / 4 * (1 - (8 / 12) ** 2) * 500), "annulus ~ 218.2 ft3");
  assert.ok(near(r.hole_volume_gal, holeGal), "~ 2937.6 gal");
  assert.ok(near(r.fluid_required_gal, holeGal * 3), "3x hole volume ~ 8812.8 gal");
  assert.ok(near(r.bentonite_lb, holeGal * 3 / 100 * 40), "~ 3525 lb");
  assert.ok(near(r.pumping_time_min, holeGal * 3 / 100), "fluid / pump rate ~ 88.1 min");
  assert.ok(near(r.returns_gal, holeGal * 3 * 0.70), "~ 6169 gal");
  assert.ok(near(r.lost_to_formation_gal, holeGal * 3 * 0.30), "fluid - returns ~ 2644 gal");
});

test("the product pipe must be smaller than the reamed hole", () => {
  const r = compute({ ream_diameter_in: 8, pipe_diameter_in: 12, bore_length_ft: 500, fluid_multiplier: 3, bentonite_lb_per_100gal: 40, pump_rate_gpm: 100, returns_fraction_pct: 70 });
  assert.ok(r.error, "pipe >= ream is rejected");
});
