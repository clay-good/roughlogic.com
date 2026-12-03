// Desiccant dehumidifier process airflow (IICRC S500 mass balance): value-pin (calc-restoration.js).
//
// computeDesiccantAirflow: lb_per_hr = pints/day x 1.043 / 24 (1.043 lb per pint of water);
//   process_cfm = lb_per_hr x 7000 / (4.5 x grain_depression), where 7000 grains/lb and
//   4.5 = 60 min/hr x 0.075 lb/ft^3 standard air; units = ceil(process_cfm / nameplate).
// Only the generic sweeps drove it. The 1.043 lb/pint, 7000 grains/lb, and the 4.5 standard-air
// factor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDesiccantAirflow } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300 pints/day, 60 grain depression, 2000 cfm unit -> 338 cfm, 1 unit", () => {
  const r = computeDesiccantAirflow({ required_pints_per_day: 300, design_grain_depression: 60, nameplate_process_cfm: 2000 });
  assert.ok(near(r.lb_per_hr, 300 * 1.043 / 24), "lb/hr = pints/day x 1.043 / 24");
  assert.equal(r.lb_per_hr, 13.0375);
  assert.ok(near(r.process_cfm, r.lb_per_hr * 7000 / (4.5 * 60)), "cfm = lb/hr x 7000 / (4.5 x depression)");
  assert.ok(near(r.process_cfm, 338.00925925925924));
  assert.equal(r.units_needed, 1, "ceil(338 / 2000) = 1");
});

test("Required airflow is inverse in the grain depression", () => {
  const wide = computeDesiccantAirflow({ required_pints_per_day: 300, design_grain_depression: 60, nameplate_process_cfm: 2000 });
  const narrow = computeDesiccantAirflow({ required_pints_per_day: 300, design_grain_depression: 30, nameplate_process_cfm: 2000 });
  assert.ok(near(narrow.process_cfm, wide.process_cfm * 2), "half the depression needs twice the airflow");
});

test("More removal demand needs more units (ceiling of the airflow ratio)", () => {
  const r = computeDesiccantAirflow({ required_pints_per_day: 3000, design_grain_depression: 60, nameplate_process_cfm: 2000 });
  assert.ok(near(r.process_cfm, 3380.0925925925924), "ten times the demand, ten times the airflow");
  assert.equal(r.units_needed, 2, "ceil(3380 / 2000) = 2");
});

test("Guards: non-positive demand, depression, or nameplate airflow", () => {
  assert.ok(computeDesiccantAirflow({ required_pints_per_day: 0, design_grain_depression: 60, nameplate_process_cfm: 2000 }).error, "zero demand refused");
  assert.ok(computeDesiccantAirflow({ required_pints_per_day: 300, design_grain_depression: 0, nameplate_process_cfm: 2000 }).error, "zero depression refused");
  assert.ok(computeDesiccantAirflow({ required_pints_per_day: 300, design_grain_depression: 60, nameplate_process_cfm: 0 }).error, "zero nameplate airflow refused");
});
