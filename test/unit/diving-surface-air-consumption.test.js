// Surface air consumption and rock-bottom reserve: value-pin (calc-diving.js).
//
// computeSurfaceAirConsumption: consumption at depth = SAC x absolute pressure (1 + depth/33); the
//   rock-bottom reserve is the team's elevated rate over the ascent (at the average ascent pressure), the
//   stop, and the final ascent to the surface; usable gas = cylinder - reserve. Expected values authored
//   from those relations, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSurfaceAirConsumption as compute } from "../../calc-diving.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.65 cuft/min SAC, 80 ft, 25 min, 80 cuft cylinder, 2-diver team", () => {
  const r = compute({ sac_cuft_per_min: 0.65, planned_depth_ft: 80, planned_bottom_time_min: 25, cylinder_volume_cuft: 80, team_size: 2, ascent_rate_fpm: 30, stop_depth_ft: 15, stop_time_min: 3, stress_sac_cuft_per_min: 1.0, feet_per_atm: 33 });
  const ata = 1 + 80 / 33;
  const rate = 0.65 * ata;
  assert.ok(near(r.depth_ata, ata), "3.42 ata");
  assert.ok(near(r.rate_at_depth_cuft_min, rate), "~ 2.23 cuft/min");
  assert.ok(near(r.bottom_gas_cuft, rate * 25), "~ 55.6 cuft for the bottom time");
  // Rock bottom: ascent (80->15 at 30 fpm, avg pressure), stop (3 min at 15 ft), final ascent (15->0).
  const ascent = 2 * 1.0 * ((80 - 15) / 30) * (1 + ((80 + 15) / 2) / 33);
  const stop = 2 * 1.0 * 3 * (1 + 15 / 33);
  const finalAscent = 2 * 1.0 * (15 / 30) * (1 + (15 / 2) / 33);
  assert.ok(near(r.ascent_gas_cuft, ascent), "~ 10.57 cuft ascending");
  assert.ok(near(r.stop_gas_cuft, stop), "~ 8.73 cuft on the stop");
  assert.ok(near(r.rock_bottom_cuft, ascent + stop + finalAscent), "~ 20.5 cuft reserve");
  assert.ok(near(r.usable_gas_cuft, 80 - (ascent + stop + finalAscent)), "~ 59.5 cuft usable");
  assert.ok(near(r.max_bottom_time_min, (80 - (ascent + stop + finalAscent)) / rate), "~ 26.7 min");
  assert.ok(near(r.naive_bottom_time_min, 80 / rate), "~ 35.9 min on raw capacity");
});

test("a reserve that consumes the whole cylinder leaves no usable gas (rejected)", () => {
  assert.ok(compute({ sac_cuft_per_min: 0.65, planned_depth_ft: 150, planned_bottom_time_min: 20, cylinder_volume_cuft: 10, team_size: 4, stress_sac_cuft_per_min: 1.5 }).error);
});
