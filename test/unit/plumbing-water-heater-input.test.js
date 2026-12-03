// Water heater input for a target recovery: value-pin (calc-plumbing.js).
//
// computeWaterHeaterInput: from recovery gph = (input BTU/hr x efficiency) / (8.33 x delta-T), the
//   required input = recovery x 8.33 x delta-T / efficiency; electric kW = input / 3412; 8.33 is the
//   pounds of a gallon of water. Only the generic sweeps drove it. The inverted recovery relation and
//   the 8.33 water weight are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWaterHeaterInput } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 gph recovery, 50 -> 120 F, gas 0.80 -> ~29,155 BTU/hr", () => {
  const r = computeWaterHeaterInput({ heater_type: "gas_atmospheric", target_recovery_gph: 40, incoming_F: 50, setpoint_F: 120 });
  assert.equal(r.delta_T_F, 70, "setpoint - incoming");
  assert.ok(near(r.efficiency, 0.80), "gas atmospheric default");
  assert.ok(near(r.input_btu_hr, 40 * 8.33 * 70 / 0.80), "input = rec x 8.33 x dT / eff");
  assert.ok(near(r.input_kw, (40 * 8.33 * 70 / 0.80) / 3412), "BTU/hr -> kW");
  assert.ok(r.input_btu_hr > 29150 && r.input_btu_hr < 29160, "~29,155 BTU/hr");
});

test("A more efficient heater needs less input for the same recovery", () => {
  const low = computeWaterHeaterInput({ target_recovery_gph: 40, incoming_F: 50, setpoint_F: 120, efficiency: 0.80 });
  const high = computeWaterHeaterInput({ target_recovery_gph: 40, incoming_F: 50, setpoint_F: 120, efficiency: 0.95 });
  assert.ok(high.input_btu_hr < low.input_btu_hr, "higher efficiency, lower input");
});

test("Guards: non-positive recovery, setpoint not above incoming, efficiency as percent", () => {
  assert.ok(computeWaterHeaterInput({ target_recovery_gph: 0, incoming_F: 50, setpoint_F: 120 }).error, "zero recovery refused");
  assert.ok(computeWaterHeaterInput({ target_recovery_gph: 40, incoming_F: 120, setpoint_F: 120 }).error, "no rise refused");
  assert.ok(computeWaterHeaterInput({ target_recovery_gph: 40, incoming_F: 50, setpoint_F: 120, efficiency: 80 }).error, "percent efficiency refused");
});
