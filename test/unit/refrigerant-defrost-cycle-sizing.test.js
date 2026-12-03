// Defrost cycle heat and time: value-pin (calc-refrigerant.js).
//
// computeDefrostCycleSizing: sensible = frost x 0.5 x (32 - coil temp) to warm the ice to its melt point;
//   latent = frost x 144 Btu/lb to melt it; meltwater = frost x 1.0 x (drain - 32); coil warm-up = coil mass
//   x cp x rise; total = useful / efficiency; time = total / heater Btu/hr. Only the generic sweeps drove it.
//   The ice-melt heat balance is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDefrostCycleSizing as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 lb frost at -10 F, 5000 Btu/hr heater, 0.8 eff -> 210 sensible, 1440 latent, 2062.5 Btu, 24.75 min", () => {
  const r = compute({ frost_lb: 10, coil_temp_f: -10, coil_mass_lb: 0, coil_specific_heat: 0.10, coil_temp_rise_f: 0, heater_btuh: 5000, defrost_efficiency: 0.8, drain_temp_f: 32 });
  assert.ok(near(r.sensible_btu, 10 * 0.5 * (32 - (-10))), "ice specific heat 0.5, warm to 32 F = 210 Btu");
  assert.ok(near(r.latent_btu, 10 * 144), "144 Btu/lb latent heat of fusion = 1440 Btu");
  assert.ok(near(r.meltwater_btu, 10 * 1.0 * (32 - 32)), "no meltwater superheat at a 32 F drain");
  assert.ok(near(r.total_btu, (210 + 1440) / 0.8), "useful / efficiency = 2062.5 Btu");
  assert.ok(near(r.defrost_min, r.total_btu / 5000 * 60), "time = total / heater, 24.75 min");
});

test("Warming the coil mass adds to the total defrost heat", () => {
  const bare = compute({ frost_lb: 10, coil_temp_f: -10, heater_btuh: 5000 }).total_btu;
  const withcoil = compute({ frost_lb: 10, coil_temp_f: -10, coil_mass_lb: 50, coil_specific_heat: 0.10, coil_temp_rise_f: 50, heater_btuh: 5000 }).total_btu;
  assert.ok(withcoil > bare, "coil warm-up adds heat");
});

test("Guards: non-positive frost/heater, coil not below freezing, efficiency out of (0,1]", () => {
  assert.ok(compute({ frost_lb: 0, coil_temp_f: -10, heater_btuh: 5000 }).error, "zero frost refused");
  assert.ok(compute({ frost_lb: 10, coil_temp_f: 40, heater_btuh: 5000 }).error, "coil above freezing refused");
  assert.ok(compute({ frost_lb: 10, coil_temp_f: -10, heater_btuh: 5000, defrost_efficiency: 1.5 }).error, "efficiency > 1 refused");
});
