// Radiant exposure separation (point-source): value-pin (calc-fire.js).
//
// computeRadiantExposureSeparation: radiated power = radiative fraction x heat release; treated as a
//   point source the flux falls with distance squared, so separation = sqrt(radiated / (4 pi flux));
//   flux at a distance = radiated / (4 pi d^2). Authored from the inverse-square point-source model, not
//   the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRadiantExposureSeparation as compute } from "../../calc-fire.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 MW fire at 0.3 reaches the 12.6 kW/m^2 wood-ignition threshold at ~3.08 m (~10 ft)", () => {
  const r = compute({ heat_release_kw: 5000, radiative_fraction: 0.3, target_flux_kwm2: 12.6 });
  assert.ok(near(r.radiated_power_kw, 1500), "0.3 * 5000");
  assert.ok(near(r.separation_m, Math.sqrt(1500 / (4 * Math.PI * 12.6))), "3.078 m");
  assert.ok(near(r.separation_ft, Math.sqrt(1500 / (4 * Math.PI * 12.6)) * 3.28084), "~10.1 ft");
});

test("a tenfold fire only widens separation ~threefold (square root)", () => {
  const r = compute({ heat_release_kw: 50000, radiative_fraction: 0.3, target_flux_kwm2: 12.6 });
  assert.ok(near(r.radiated_power_kw, 15000), "0.3 * 50000");
  assert.ok(near(r.separation_m, Math.sqrt(15000 / (4 * Math.PI * 12.6))), "9.733 m");
  assert.ok(near(r.separation_ft, 9.733195 * 3.28084, 1e-4), "~31.9 ft, not 10x");
});

test("flux at a stated distance follows the inverse square", () => {
  const r = compute({ heat_release_kw: 5000, radiative_fraction: 0.3, target_flux_kwm2: 12.6, evaluate_distance_ft: 10 });
  const dm = 10 / 3.28084;
  assert.ok(near(r.flux_at_distance, 1500 / (4 * Math.PI * dm ** 2)), "radiated / (4 pi d^2)");
});
