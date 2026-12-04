// VAV box airflow limits: value-pin (calc-hvacsystems.js).
//
// computeVavBoxAirflow: max = load/(1.08 dT); turndown cfm = turndown * max; min = max(ventilation,
//   turndown cfm). Only the generic sweeps drove it. Values authored from the sensible-heat equation and
//   ASHRAE 62.1 minimum, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVavBoxAirflow as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("36k Btu/h, 20 dF, 200 cfm vent, 0.30 turndown -> max 1666.7, min 500 (turndown governs)", () => {
  const r = compute({ zone_sensible_btuh: 36000, supply_dt_f: 20, ventilation_cfm: 200, turndown: 0.30 });
  assert.ok(near(r.cfm_max, 36000 / (1.08 * 20)), "load/(1.08 dT)");
  assert.ok(near(r.turndown_cfm, 0.30 * 36000 / (1.08 * 20)), "turndown x max = 500");
  assert.ok(near(r.cfm_min, 500), "larger of vent and turndown");
  assert.equal(r.min_governed_by, "turndown", "200 vent < 500 turndown");
});

test("A high ventilation minimum governs the box minimum", () => {
  const r = compute({ zone_sensible_btuh: 36000, supply_dt_f: 20, ventilation_cfm: 800, turndown: 0.30 });
  assert.ok(near(r.cfm_min, 800), "ventilation wins");
  assert.equal(r.min_governed_by, "ventilation");
});

test("Guards: non-positive load/dT, turndown out of (0,1]", () => {
  assert.ok(compute({ zone_sensible_btuh: 0, supply_dt_f: 20, turndown: 0.3 }).error, "zero load");
  assert.ok(compute({ zone_sensible_btuh: 36000, supply_dt_f: 0, turndown: 0.3 }).error, "zero dt");
  assert.ok(compute({ zone_sensible_btuh: 36000, supply_dt_f: 20, turndown: 1.5 }).error, "turndown > 1");
});
