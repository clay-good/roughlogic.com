// Stairwell pressurization (NFPA 92): value-pin (calc-firesprinkler.js).
//
// computeStairwellPressurization: airflow = 2610 x leakage x sqrt(pressure); door opening force =
//   closer + 5.2 x W x (W x H) x pressure / (2(W - setback)); max allowable pressure solved from the
//   force limit. Authored from the orifice-flow and door-moment relations, not the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStairwellPressurization as compute } from "../../calc-firesprinkler.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.5 ft^2 leakage at 0.15 in wg, 3x7 door, 3 in knob, 10 lbf closer, 30 lbf limit", () => {
  const r = compute({ leakage_area_sqft: 2.5, pressure_inwg: 0.15, door_width_ft: 3, door_height_ft: 7, knob_setback_in: 3, closer_force_lbf: 10, force_limit_lbf: 30 });
  assert.ok(near(r.airflow_cfm, 2610 * 2.5 * Math.sqrt(0.15)), "2527 cfm (square-root law)");
  const lever = 2 * (3 - 0.25), pf = 5.2 * 3 * 21 * 0.15 / lever;
  assert.ok(near(r.pressure_force_lbf, pf), "8.93 lbf from pressure");
  assert.ok(near(r.door_force_lbf, 10 + pf), "18.93 lbf total");
  assert.ok(near(r.margin_lbf, 30 - (10 + pf)), "11.07 lbf margin");
  assert.ok(near(r.max_pressure_inwg, (30 - 10) * lever / (5.2 * 3 * 21)), "0.336 in wg ceiling");
  assert.match(r.verdict, /PASSES/);
});

test("Guards: nonpositive leakage, force limit not above the closer", () => {
  assert.ok(compute({ leakage_area_sqft: 0, pressure_inwg: 0.15 }).error, "leakage > 0");
  assert.ok(compute({ leakage_area_sqft: 2.5, pressure_inwg: 0.15, closer_force_lbf: 30, force_limit_lbf: 30 }).error, "limit > closer");
});
