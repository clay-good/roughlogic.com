// Chilled-water delta-T and the pumping penalty: value-pin (calc-hvacservice.js).
//
// computeChilledWaterDeltaT: for water, dT = load / (500 x gpm), where 500 = 8.34 lb/gal x 60 min/hr
//   x c_p 1.0. Design flow = load / (500 x design_dT); excess = actual - design; by the pump affinity
//   laws power follows the CUBE of flow, so pump_penalty = (actual/design)^3. tons = load / 12,000.
//   Only the generic sweeps drove it. The 500 factor and the cube law are authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChilledWaterDeltaT } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("240 tons, 600 gpm against a 12 deg design -> 9.6 deg, 120 gpm over, 1.95x pump power", () => {
  const load = 240 * 12000; // 2,880,000 btuh
  const r = computeChilledWaterDeltaT({ load_btuh: load, actual_gpm: 600, design_delta_t_f: 12 });
  assert.ok(near(r.actual_delta_t_f, load / (500 * 600)), "dT = load / (500 gpm)");
  assert.equal(r.actual_delta_t_f, 9.6);
  assert.ok(near(r.design_flow_gpm, load / (500 * 12)), "design flow = load / (500 design dT)");
  assert.equal(r.design_flow_gpm, 480);
  assert.equal(r.excess_flow_gpm, 120);
  assert.ok(near(r.excess_pct, 25), "120 / 480 = 25% over");
  assert.ok(near(r.pump_penalty, (600 / 480) ** 3), "power follows the cube of flow");
  assert.ok(near(r.pump_penalty, 1.953125));
  assert.equal(r.tons, 240);
});

test("At the design delta-T exactly there is no excess flow and no penalty", () => {
  const load = 480000;
  const r = computeChilledWaterDeltaT({ load_btuh: load, actual_gpm: load / (500 * 10), design_delta_t_f: 10 });
  assert.ok(near(r.excess_flow_gpm, 0), "flow equals design");
  assert.ok(near(r.pump_penalty, 1), "no penalty at design flow");
});

test("Guards: non-positive load, flow, design delta-T", () => {
  assert.ok(computeChilledWaterDeltaT({ load_btuh: 0, actual_gpm: 600, design_delta_t_f: 12 }).error, "zero load refused");
  assert.ok(computeChilledWaterDeltaT({ load_btuh: 1e6, actual_gpm: 0, design_delta_t_f: 12 }).error, "zero flow refused");
  assert.ok(computeChilledWaterDeltaT({ load_btuh: 1e6, actual_gpm: 600, design_delta_t_f: 0 }).error, "zero design dT refused");
});
