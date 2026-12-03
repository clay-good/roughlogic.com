// Heat-pump seasonal energy and fuel-cost comparison (AHRI 210/240 HSPF): value-pin (calc-hvac.js).
//
// computeHeatPumpSeasonalEnergy: HSPF is Btu delivered per Wh = kBtu/kWh, so hp_kwh = load_MMBtu x 1000 / HSPF;
//   electric resistance at COP 1 uses 3,412 Btu/kWh: resistance_kwh = load x 1e6 / 3412; gas therms =
//   load x 10 therms-per-MMBtu / AFUE. Costs = units x rate. Only the generic sweeps drove it. The HSPF
//   conversion and the fuel comparison are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHeatPumpSeasonalEnergy } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 MMBtu load, HSPF 9, $0.15/kWh, 0.95 AFUE, $1.20/therm", () => {
  const r = computeHeatPumpSeasonalEnergy({ seasonal_load_mmbtu: 40, hspf: 9, rate_kwh: 0.15, afue: 0.95, rate_therm: 1.20 });
  assert.ok(near(r.hp_kwh, 40 * 1000 / 9), "hp kWh = load (as kBtu) / HSPF");
  assert.ok(near(r.hp_kwh, 4444.444444444444));
  assert.ok(near(r.hp_cost, r.hp_kwh * 0.15), "hp cost = kWh x rate");
  assert.ok(near(r.resistance_kwh, 40 * 1e6 / 3412), "resistance kWh = load Btu / 3412 (COP 1)");
  assert.ok(near(r.resistance_kwh, 11723.329425556858));
  assert.ok(near(r.gas_therms, 40 * 10 / 0.95), "gas therms = load x 10 / AFUE");
  assert.ok(near(r.gas_therms, 421.0526315789474));
  assert.ok(near(r.gas_cost, r.gas_therms * 1.20));
});

test("A higher HSPF uses proportionally less electricity; the heat pump beats resistance by HSPF/3.412", () => {
  const base = computeHeatPumpSeasonalEnergy({ seasonal_load_mmbtu: 40, hspf: 9, rate_kwh: 0.15 });
  const better = computeHeatPumpSeasonalEnergy({ seasonal_load_mmbtu: 40, hspf: 12, rate_kwh: 0.15 });
  assert.ok(near(better.hp_kwh / base.hp_kwh, 9 / 12), "kWh is inverse in HSPF");
  assert.ok(near(base.resistance_kwh / base.hp_kwh, 9 / 3.412), "HSPF 9 beats COP-1 resistance by 9/3.412");
});

test("No gas rate -> gas figures are null (comparison skipped)", () => {
  const r = computeHeatPumpSeasonalEnergy({ seasonal_load_mmbtu: 40, hspf: 9, rate_kwh: 0.15 });
  assert.equal(r.gas_therms, null);
  assert.equal(r.gas_cost, null);
});

test("Guards: non-positive load or HSPF, AFUE outside (0,1], negative rate", () => {
  assert.ok(computeHeatPumpSeasonalEnergy({ seasonal_load_mmbtu: 0, hspf: 9, rate_kwh: 0.15 }).error, "zero load refused");
  assert.ok(computeHeatPumpSeasonalEnergy({ seasonal_load_mmbtu: 40, hspf: 0, rate_kwh: 0.15 }).error, "zero HSPF refused");
  assert.ok(computeHeatPumpSeasonalEnergy({ seasonal_load_mmbtu: 40, hspf: 9, rate_kwh: 0.15, afue: 1.5 }).error, "AFUE over 1 refused");
  assert.ok(computeHeatPumpSeasonalEnergy({ seasonal_load_mmbtu: 40, hspf: 9, rate_kwh: -0.15 }).error, "negative rate refused");
});
