// Furnace airflow -> predicted temperature rise: value-pin (calc-hvacservice.js).
//
// computeFurnaceAirflowToRise: from the sensible-heat relation Qs = 1.08 x CFM x dT, output =
//   input x efficiency/100, rise = output / (1.08 x CFM), supply = return + rise. The rating-plate
//   rise range (commonly 40-70 F) governs the verdict. Only the generic sweeps drove it. The 1.08
//   sensible-heat factor is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFurnaceAirflowToRise } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("80,000 BTU/hr, 80% eff, 1200 CFM, 70 F return -> 64,000 out, ~49.4 F rise, ~119.4 F supply", () => {
  const r = computeFurnaceAirflowToRise({ input_btuh: 80000, efficiency_pct: 80, cfm: 1200, return_air_F: 70, rise_min_F: 40, rise_max_F: 70 });
  assert.equal(r.output_btuh, 64000, "output = input x eff");
  assert.ok(near(r.delta_T_F, 64000 / (1.08 * 1200)), "rise = output / (1.08 CFM)");
  assert.ok(near(r.delta_T_F, 49.38271604938271));
  assert.ok(near(r.supply_air_F, 70 + r.delta_T_F), "supply = return + rise");
  assert.match(r.verdict, /in range/, "within the 40-70 F plate range");
});

test("Lower airflow raises the rise (inverse) and can exceed the plate maximum", () => {
  const r = computeFurnaceAirflowToRise({ input_btuh: 80000, efficiency_pct: 80, cfm: 700, return_air_F: 70, rise_min_F: 40, rise_max_F: 70 });
  assert.ok(near(r.delta_T_F, 64000 / (1.08 * 700)), "rise = output / (1.08 CFM)");
  assert.ok(r.delta_T_F > 70, "700 CFM overshoots the 70 F maximum");
  assert.match(r.verdict, /rise high/);
});

test("Rise is inverse in airflow: half the CFM, double the rise", () => {
  const a = computeFurnaceAirflowToRise({ input_btuh: 80000, efficiency_pct: 80, cfm: 1200, return_air_F: 70 });
  const b = computeFurnaceAirflowToRise({ input_btuh: 80000, efficiency_pct: 80, cfm: 600, return_air_F: 70 });
  assert.ok(near(b.delta_T_F, a.delta_T_F * 2), "half the airflow, twice the rise");
});

test("Guards: missing return, non-positive input/eff/cfm, eff over 100, inverted plate range, fraction eff", () => {
  assert.ok(computeFurnaceAirflowToRise({ input_btuh: 80000, cfm: 1200, return_air_F: null }).error, "missing return refused");
  assert.ok(computeFurnaceAirflowToRise({ input_btuh: 0, cfm: 1200, return_air_F: 70 }).error, "zero input refused");
  assert.ok(computeFurnaceAirflowToRise({ input_btuh: 80000, cfm: 0, return_air_F: 70 }).error, "zero CFM refused");
  assert.ok(computeFurnaceAirflowToRise({ input_btuh: 80000, efficiency_pct: 120, cfm: 1200, return_air_F: 70 }).error, "eff over 100 refused");
  assert.ok(computeFurnaceAirflowToRise({ input_btuh: 80000, efficiency_pct: 0.8, cfm: 1200, return_air_F: 70 }).error, "fraction efficiency refused");
  assert.ok(computeFurnaceAirflowToRise({ input_btuh: 80000, cfm: 1200, return_air_F: 70, rise_min_F: 84, rise_max_F: 70 }).error, "inverted plate range refused");
});
