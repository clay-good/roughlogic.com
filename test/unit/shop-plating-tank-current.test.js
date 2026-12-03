// Electroplating current, rate, and time (Faraday's law): value-pin (calc-shop.js).
//
// computePlatingTankCurrent is Faraday's law of electrolysis:
//   total current = current density x area
//   mass rate (g/s) = I x atomic_weight / (valence x 96485) x current efficiency
//   thickness rate = (mass rate / density) / area_cm2 ; time = target_cm / thickness rate
// Only the generic sweeps drove it. The 96485 C/mol Faraday constant, the mass-rate law, and
// the nickel 800 A / 30 min anchor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePlatingTankCurrent } from "../../calc-shop.js";

const F = 96485;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Nickel: 40 A/ft^2 over 20 ft^2, 95% eff, 0.001 in -> 800 A, ~30 min", () => {
  const r = computePlatingTankCurrent({ current_density_asf: 40, part_area_sqft: 20, atomic_weight: 58.69, valence: 2, metal_density_gcc: 8.9, current_efficiency: 0.95, target_thickness_in: 0.001 });
  assert.ok(near(r.total_current_a, 40 * 20), "I = current density x area = 800 A");
  assert.ok(near(r.mass_rate_g_s, 800 * 58.69 / (2 * F) * 0.95), "mass rate = I AW / (z F) x efficiency");
  assert.ok(near(r.mass_rate_g_s, 0.23114681038503393));
  assert.ok(near(r.area_cm2, 20 * 929.0304), "ft^2 -> cm^2 x 929.0304");
  assert.ok(near(r.plating_time_min, r.plating_time_s / 60));
  assert.ok(near(r.plating_time_min, 30.286179286397225), "~30 minutes for a mil of nickel");
  assert.ok(near(r.thickness_rate_in_hr, 0.001981101658040718), "~1.98 mils/hr");
});

test("Mass rate is proportional to charge and to current efficiency", () => {
  const base = computePlatingTankCurrent({ current_density_asf: 40, part_area_sqft: 20, atomic_weight: 58.69, valence: 2, metal_density_gcc: 8.9, current_efficiency: 0.95, target_thickness_in: 0.001 });
  const dblArea = computePlatingTankCurrent({ current_density_asf: 40, part_area_sqft: 40, atomic_weight: 58.69, valence: 2, metal_density_gcc: 8.9, current_efficiency: 0.95, target_thickness_in: 0.001 });
  assert.ok(near(dblArea.total_current_a, 1600), "twice the area needs twice the current to plate in the same time");
  assert.ok(near(dblArea.plating_time_min, base.plating_time_min), "current density, not total current, sets the rate");
  const lowEff = computePlatingTankCurrent({ current_density_asf: 40, part_area_sqft: 20, atomic_weight: 58.69, valence: 2, metal_density_gcc: 8.9, current_efficiency: 0.15, target_thickness_in: 0.001 });
  assert.ok(near(lowEff.mass_rate_g_s, base.mass_rate_g_s * 0.15 / 0.95), "mass rate scales with current efficiency");
});

test("A higher valence deposits proportionally less mass per coulomb", () => {
  const z2 = computePlatingTankCurrent({ current_density_asf: 40, part_area_sqft: 20, atomic_weight: 58.69, valence: 2, metal_density_gcc: 8.9, current_efficiency: 0.95, target_thickness_in: 0.001 });
  const z3 = computePlatingTankCurrent({ current_density_asf: 40, part_area_sqft: 20, atomic_weight: 58.69, valence: 3, metal_density_gcc: 8.9, current_efficiency: 0.95, target_thickness_in: 0.001 });
  assert.ok(near(z3.mass_rate_g_s, z2.mass_rate_g_s * 2 / 3), "valence 3 vs 2 -> 2/3 the mass rate");
});

test("Guards: non-positive density/area/weight/valence and out-of-range efficiency are refused", () => {
  assert.ok(computePlatingTankCurrent({ current_density_asf: 0, part_area_sqft: 20, atomic_weight: 58.69, valence: 2, metal_density_gcc: 8.9, target_thickness_in: 0.001 }).error, "zero current density refused");
  assert.ok(computePlatingTankCurrent({ current_density_asf: 40, part_area_sqft: 20, atomic_weight: 0, valence: 2, metal_density_gcc: 8.9, target_thickness_in: 0.001 }).error, "zero atomic weight refused");
  assert.ok(computePlatingTankCurrent({ current_density_asf: 40, part_area_sqft: 20, atomic_weight: 58.69, valence: 0, metal_density_gcc: 8.9, target_thickness_in: 0.001 }).error, "zero valence refused");
  assert.ok(computePlatingTankCurrent({ current_density_asf: 40, part_area_sqft: 20, atomic_weight: 58.69, valence: 2, metal_density_gcc: 8.9, current_efficiency: 1.5, target_thickness_in: 0.001 }).error, "efficiency > 1 refused");
});
