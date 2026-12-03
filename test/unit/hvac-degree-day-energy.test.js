// Degree-day annual heating energy and fuel (ASHRAE base-65): value-pin (calc-hvac.js).
//
// computeDegreeDayEnergy: Q = 24 x HDD x UA (Btu); fuel_btu = Q/efficiency; fuel_units = fuel_btu/unit,
//   with 1 therm = 1e5 Btu, 1 gal oil = 138,500 Btu, 1 kWh = 3,412 Btu; cost = fuel_units x price.
//   Blank efficiency defaults to 1.0 electric / 0.80 combustion.
// Only the generic sweeps drove it. The 24 h/day, the fuel energy contents, and the Q/efficiency
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDegreeDayEnergy } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("UA 500, 6000 HDD, 0.80 AFUE gas at $1.50/therm -> 72 MMBtu, 900 therms, $1,350", () => {
  const r = computeDegreeDayEnergy({ ua_btuhf: 500, hdd: 6000, eff: 0.8, fuel: "gas", price: 1.5 });
  assert.ok(near(r.q_mmbtu, 24 * 6000 * 500 / 1e6), "Q = 24 x HDD x UA");
  assert.equal(r.q_mmbtu, 72);
  assert.ok(near(r.fuel_units, (24 * 6000 * 500 / 0.8) / 1e5), "therms = (Q/eff) / 100,000");
  assert.equal(r.fuel_units, 900);
  assert.equal(r.unit_label, "therms");
  assert.ok(near(r.cost, 900 * 1.5), "cost = units x price");
  assert.equal(r.cost, 1350);
});

test("Electric with no efficiency entered defaults to 1.0 (resistance), 3,412 Btu/kWh", () => {
  const r = computeDegreeDayEnergy({ ua_btuhf: 500, hdd: 6000, fuel: "electric", price: 0.15 });
  assert.ok(near(r.fuel_units, (24 * 6000 * 500 / 1.0) / 3412), "kWh = Q / 3412 at COP 1");
  assert.ok(near(r.fuel_units, 21101.992966002344));
  assert.equal(r.unit_label, "kWh");
  assert.ok(near(r.cost, 21101.992966002344 * 0.15));
});

test("Energy scales directly with UA (a 20% better envelope is a 20% lower bill)", () => {
  const base = computeDegreeDayEnergy({ ua_btuhf: 500, hdd: 6000, eff: 0.8, fuel: "gas", price: 1.5 });
  const tight = computeDegreeDayEnergy({ ua_btuhf: 400, hdd: 6000, eff: 0.8, fuel: "gas", price: 1.5 });
  assert.ok(near(tight.cost / base.cost, 400 / 500), "cost tracks UA one-for-one");
});

test("Guards: non-positive UA or HDD, a percent typed for efficiency, and a bad fuel", () => {
  assert.ok(computeDegreeDayEnergy({ ua_btuhf: 0, hdd: 6000, fuel: "gas" }).error, "zero UA refused");
  assert.ok(computeDegreeDayEnergy({ ua_btuhf: 500, hdd: 0, fuel: "gas" }).error, "zero HDD refused");
  assert.ok(computeDegreeDayEnergy({ ua_btuhf: 500, hdd: 6000, eff: 80, fuel: "gas" }).error, "efficiency of 80 (percent) refused");
  assert.ok(computeDegreeDayEnergy({ ua_btuhf: 500, hdd: 6000, fuel: "wood" }).error, "unknown fuel refused");
});
