// Engine fuel burn from horsepower and BSFC: value-pin (calc-mechanic.js).
//
// computeEngineFuelBurnGph is the BSFC fuel-flow relation:
//   lb/hr = HP x BSFC ; gph = lb/hr / fuel density ; run time = tank / gph
// Only the generic sweeps drove it. The HP x BSFC flow, the /density volume, and the tank/gph
// endurance are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEngineFuelBurnGph } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300 hp, 0.37 BSFC, 7.1 lb/gal diesel, 200 gal -> 15.6 gph, ~12.8 h", () => {
  const r = computeEngineFuelBurnGph({ horsepower: 300, bsfc_lb_hp_hr: 0.37, density_lb_gal: 7.1, tank_gal: 200 });
  assert.ok(near(r.lb_per_hr, 300 * 0.37), "lb/hr = HP x BSFC");
  assert.equal(r.lb_per_hr, 111);
  assert.ok(near(r.gph, r.lb_per_hr / 7.1), "gph = lb/hr / density");
  assert.ok(near(r.gph, 15.63380281690141));
  assert.ok(near(r.run_hours, 200 / r.gph), "run time = tank / gph");
  assert.ok(near(r.run_hours, 12.792792792792792));
});

test("With no tank size the run time is null, not zero", () => {
  const r = computeEngineFuelBurnGph({ horsepower: 300, bsfc_lb_hp_hr: 0.37, density_lb_gal: 7.1, tank_gal: 0 });
  assert.equal(r.run_hours, null, "no tank entered -> no endurance figure");
  assert.ok(near(r.gph, 300 * 0.37 / 7.1), "burn rate still computed");
});

test("A gasoline engine of the same power burns more volume (higher BSFC, lower density)", () => {
  const diesel = computeEngineFuelBurnGph({ horsepower: 300, bsfc_lb_hp_hr: 0.37, density_lb_gal: 7.1 });
  const gas = computeEngineFuelBurnGph({ horsepower: 300, bsfc_lb_hp_hr: 0.50, density_lb_gal: 6.1 });
  assert.ok(gas.gph > diesel.gph, "gasoline burns more gph at the same power");
  assert.ok(near(gas.gph, 300 * 0.50 / 6.1));
});

test("Guards: non-positive hp/BSFC/density and a negative tank are refused", () => {
  assert.ok(computeEngineFuelBurnGph({ horsepower: 0, bsfc_lb_hp_hr: 0.37, density_lb_gal: 7.1 }).error, "zero hp refused");
  assert.ok(computeEngineFuelBurnGph({ horsepower: 300, bsfc_lb_hp_hr: 0, density_lb_gal: 7.1 }).error, "zero BSFC refused");
  assert.ok(computeEngineFuelBurnGph({ horsepower: 300, bsfc_lb_hp_hr: 0.37, density_lb_gal: 0 }).error, "zero density refused");
  assert.ok(computeEngineFuelBurnGph({ horsepower: 300, bsfc_lb_hp_hr: 0.37, density_lb_gal: 7.1, tank_gal: -5 }).error, "negative tank refused");
});
