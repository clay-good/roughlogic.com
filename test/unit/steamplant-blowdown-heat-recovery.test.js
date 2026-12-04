// Boiler blowdown heat recovery: value-pin (calc-steamplant.js).
//
// computeBlowdownHeatRecovery: blowdown = steam / (cycles - 1) (the TDS mass balance in cycles). Heat per lb =
//   boiler-liquid enthalpy - makeup enthalpy (makeup = temp - 32). Flash fraction = (boiler-liquid - flash-
//   liquid) / flash-latent. The treatment lever (more cycles) removes pounds; recovery claws heat from the
//   pounds blown down. Expected values authored from the published relations, not read from the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBlowdownHeatRecovery as compute } from "../../calc-steamplant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5,000 lb/hr steam at 10 cycles, 60 F makeup, default enthalpies", () => {
  const r = compute({ steam_rate_lb_hr: 5000, cycles_of_concentration: 10, alt_cycles_of_concentration: 5, makeup_temp_f: 60 });
  assert.ok(near(r.blowdown_lb_hr, 5000 / (10 - 1)), "steam / (cycles - 1) = 555.6 lb/hr");
  assert.ok(near(r.blowdown_pct_of_steam, 100 / (10 - 1)), "11.11% of steam at 10 cycles");
  assert.ok(near(r.makeup_enthalpy_btu_lb, 60 - 32), "makeup enthalpy 28 BTU/lb");
  assert.ok(near(r.heat_per_lb_btu, 338.5 - 28), "boiler-liquid - makeup = 310.5 BTU/lb");
  assert.ok(near(r.heat_in_blowdown_btuh, (5000 / 9) * 310.5), "~172,500 BTU/hr down the drain");
  assert.ok(near(r.flash_fraction, (338.5 - 196.2) / 960.2), "enthalpy drop / flash latent = 14.82%");
  assert.ok(near(r.flash_steam_lb_hr, (5000 / 9) * ((338.5 - 196.2) / 960.2)), "~82.3 lb/hr flashes");
});

test("the treatment lever: going from 10 to 20 cycles halves the blowdown again", () => {
  const r = compute({ steam_rate_lb_hr: 5000, cycles_of_concentration: 10, alt_cycles_of_concentration: 20, makeup_temp_f: 60 });
  assert.ok(near(r.alt_blowdown_lb_hr, 5000 / (20 - 1)), "263.2 lb/hr at 20 cycles");
  assert.ok(near(r.blowdown_reduction_lb_hr, 5000 / 9 - 5000 / 19), "~292 lb/hr fewer by doubling the cycles");
});
