import { test } from "node:test";
import assert from "node:assert/strict";
import { computeFuelBurnRate } from "../../calc-gas.js";

const near = (a, b, tol) => Math.abs(a - b) <= tol;

// spec-v2070 reference: fuel per hour = input / higher heating value (EIA heat
// contents), a tank's fuel = size x gauge, a propane cylinder's = lb / 4.23.
test("spec-v2070: fuel per hour from the input rating", () => {
  const r = computeFuelBurnRate({ input_btuh: 100000 });
  assert.ok(near(r.fuel_per_hr, 100000 / 91500, 1e-9));
  assert.equal(r.unit, "gal");
  assert.equal(r.therms_per_hr, 1);
  assert.ok(near(r.lb_per_hr, 100000 / 91500 * 4.23, 1e-9));
  assert.ok(near(computeFuelBurnRate({ input_btuh: 138500, fuel: "heating_oil" }).fuel_per_hr, 1, 1e-12));
  assert.ok(near(computeFuelBurnRate({ input_btuh: 135000, fuel: "kerosene" }).fuel_per_hr, 1, 1e-12));
  const ng = computeFuelBurnRate({ input_btuh: 103600, fuel: "natural_gas" });
  assert.deepEqual([+ng.fuel_per_hr.toFixed(9), ng.unit, ng.lb_per_hr, ng.hours_on_tank, ng.cost_per_hr], [100, "ft3", null, null, null]);
});

test("spec-v2070: tank and cylinder firing hours, and the cost", () => {
  const t = computeFuelBurnRate({ input_btuh: 100000, tank_gal: 500, gauge_pct: 60 });
  assert.equal(t.fuel_in_tank, 300);
  assert.ok(near(t.hours_on_tank, 300 * 91500 / 100000, 1e-9)); // 274.5 h
  const c = computeFuelBurnRate({ input_btuh: 40000, cylinder_lb: 20 });
  assert.ok(near(c.fuel_in_tank, 20 / 4.23, 1e-12));
  assert.ok(near(c.hours_on_tank, 10.8156, 1e-4));
  assert.ok(near(computeFuelBurnRate({ input_btuh: 138500, fuel: "heating_oil", price_per_unit: 4 }).cost_per_hr, 4, 1e-12));
  const only = computeFuelBurnRate({ tank_gal: 500, gauge_pct: 60 });
  assert.deepEqual([only.fuel_in_tank, "fuel_per_hr" in only], [300, false]);
  assert.ok(near(computeFuelBurnRate({ input_btuh: 50000, btu_per_unit: 100000 }).fuel_per_hr, 0.5, 1e-12));
});

test("spec-v2070: refusals", () => {
  for (const bad of [{}, { input_btuh: 0 }, { input_btuh: -5 }, { input_btuh: 1e9 }, { input_btuh: 1, fuel: "coal" },
    { input_btuh: 1, cylinder_lb: 20, fuel: "kerosene" }, { input_btuh: 1, cylinder_lb: 20, tank_gal: 5 },
    { input_btuh: 1, tank_gal: 5, fuel: "natural_gas" }, { input_btuh: 1, tank_gal: 5, gauge_pct: 0 }, { input_btuh: 1, gauge_pct: 101 },
    { input_btuh: 1, price_per_unit: -1 }, { input_btuh: 1, btu_per_unit: 0 }]) {
    assert.ok("error" in computeFuelBurnRate(bad), JSON.stringify(bad));
  }
  assert.match(computeFuelBurnRate({ input_btuh: 1000 }).note, /FIRING hours/);
});
