// Furnace measured temperature rise -> implied airflow: value-pin (calc-hvacservice.js).
//
// computeFurnaceTempRise: rise = supply - return; output = input x efficiency/100; from Qs = 1.08 x
//   CFM x dT the implied airflow CFM = output / (1.08 x rise). The rating-plate rise range governs the
//   verdict. This is the inverse of the airflow-to-rise tile. Only the generic sweeps drove it. The
//   1.08 sensible-heat factor is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFurnaceTempRise } from "../../calc-hvacservice.js";
import { computeFurnaceAirflowToRise } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("70 F return, 120 F supply, 80,000 BTU/hr, 80% eff -> 50 F rise, 64,000 out, ~1185 CFM", () => {
  const r = computeFurnaceTempRise({ return_air_F: 70, supply_air_F: 120, input_btuh: 80000, efficiency_pct: 80, rise_min_F: 40, rise_max_F: 70 });
  assert.equal(r.delta_T_F, 50, "rise = supply - return");
  assert.equal(r.output_btuh, 64000, "output = input x eff");
  assert.ok(near(r.cfm, 64000 / (1.08 * 50)), "CFM = output / (1.08 rise)");
  assert.ok(near(r.cfm, 1185.1851851851852));
  assert.match(r.verdict, /in range/);
});

test("Round-trips with the airflow-to-rise tile", () => {
  const fwd = computeFurnaceAirflowToRise({ input_btuh: 80000, efficiency_pct: 80, cfm: 1200, return_air_F: 70, rise_min_F: 40, rise_max_F: 70 });
  const back = computeFurnaceTempRise({ return_air_F: 70, supply_air_F: fwd.supply_air_F, input_btuh: 80000, efficiency_pct: 80, rise_min_F: 40, rise_max_F: 70 });
  assert.ok(near(back.cfm, 1200), "the rise a 1200-CFM blower makes implies 1200 CFM");
});

test("A small rise implies a high airflow and is flagged below the plate minimum", () => {
  const r = computeFurnaceTempRise({ return_air_F: 70, supply_air_F: 100, input_btuh: 80000, efficiency_pct: 80, rise_min_F: 40, rise_max_F: 70 });
  assert.equal(r.delta_T_F, 30, "30 F rise");
  assert.ok(r.cfm > computeFurnaceTempRise({ return_air_F: 70, supply_air_F: 120, input_btuh: 80000, efficiency_pct: 80 }).cfm, "a smaller rise implies more airflow");
  assert.match(r.verdict, /rise low/);
});

test("Guards: missing return, supply not above return, non-positive input/eff, eff over 100, fraction eff", () => {
  assert.ok(computeFurnaceTempRise({ return_air_F: null, supply_air_F: 120, input_btuh: 80000 }).error, "missing return refused");
  assert.ok(computeFurnaceTempRise({ return_air_F: 120, supply_air_F: 100, input_btuh: 80000 }).error, "supply not above return refused");
  assert.ok(computeFurnaceTempRise({ return_air_F: 70, supply_air_F: 120, input_btuh: 0 }).error, "zero input refused");
  assert.ok(computeFurnaceTempRise({ return_air_F: 70, supply_air_F: 120, input_btuh: 80000, efficiency_pct: 120 }).error, "eff over 100 refused");
  assert.ok(computeFurnaceTempRise({ return_air_F: 70, supply_air_F: 120, input_btuh: 80000, efficiency_pct: 0.8 }).error, "fraction efficiency refused");
});
