// Demand-controlled ventilation airflow from a CO2 setpoint (ASHRAE 62.1 mass balance): value-pin (calc-hvac.js).
//
// computeDcvCo2Ventilation: steady-state single-zone balance C_in = C_oa + N/Q gives the per-person
//   outdoor airflow Q = gen_cfm / ((C_set - C_oa)/1e6); total = Q x occupants. Only the generic sweeps
//   drove it. The mass-balance inversion is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDcvCo2Ventilation } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 people, 1000 ppm setpoint, 400 ppm outdoor, 0.0106 cfm/person -> 17.67 cfm/person, 176.7 total", () => {
  const r = computeDcvCo2Ventilation({ n: 10, co2_set_ppm: 1000, co2_oa_ppm: 400, gen_cfm: 0.0106 });
  const dC = (1000 - 400) / 1e6;
  assert.ok(near(r.Q_person_cfm, 0.0106 / dC), "Q = generation / (setpoint - outdoor, as a fraction)");
  assert.ok(near(r.Q_person_cfm, 17.666666666666668));
  assert.ok(near(r.Q_total_cfm, 17.666666666666668 * 10), "total = per-person x occupants");
  assert.ok(near(r.Q_total_cfm, 176.66666666666669));
  assert.ok(near(r.co2_check_ppm, 1000), "plugging Q back in reproduces the setpoint");
});

test("A tighter setpoint (smaller rise over outdoor) demands more airflow", () => {
  const loose = computeDcvCo2Ventilation({ n: 10, co2_set_ppm: 1000, co2_oa_ppm: 400, gen_cfm: 0.0106 });
  const tight = computeDcvCo2Ventilation({ n: 10, co2_set_ppm: 700, co2_oa_ppm: 400, gen_cfm: 0.0106 });
  assert.ok(tight.Q_person_cfm > loose.Q_person_cfm, "a 300 ppm rise needs more air than a 600 ppm rise");
  // Halving the allowable rise doubles the airflow.
  assert.ok(near(tight.Q_person_cfm, loose.Q_person_cfm * 2), "half the rise, twice the airflow");
});

test("Total airflow scales with occupancy", () => {
  const ten = computeDcvCo2Ventilation({ n: 10, co2_set_ppm: 1000, co2_oa_ppm: 400, gen_cfm: 0.0106 });
  const twenty = computeDcvCo2Ventilation({ n: 20, co2_set_ppm: 1000, co2_oa_ppm: 400, gen_cfm: 0.0106 });
  assert.ok(near(twenty.Q_total_cfm, ten.Q_total_cfm * 2), "twice the people, twice the total air");
  assert.ok(near(twenty.Q_person_cfm, ten.Q_person_cfm), "per-person airflow is unchanged");
});

test("Guards: a setpoint at or below outdoor is unreachable; positive occupancy and generation", () => {
  assert.ok(computeDcvCo2Ventilation({ n: 10, co2_set_ppm: 400, co2_oa_ppm: 400, gen_cfm: 0.0106 }).error, "setpoint = outdoor refused");
  assert.ok(computeDcvCo2Ventilation({ n: 10, co2_set_ppm: 300, co2_oa_ppm: 400, gen_cfm: 0.0106 }).error, "setpoint below outdoor refused");
  assert.ok(computeDcvCo2Ventilation({ n: 0, co2_set_ppm: 1000, co2_oa_ppm: 400, gen_cfm: 0.0106 }).error, "zero occupancy refused");
  assert.ok(computeDcvCo2Ventilation({ n: 10, co2_set_ppm: 1000, co2_oa_ppm: 400, gen_cfm: 0 }).error, "zero generation refused");
});
