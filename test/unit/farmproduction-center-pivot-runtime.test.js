// Center-pivot application depth and runtime: value-pin (calc-farmproduction.js).
//
// computeCenterPivotRuntime: hours = area x depth x 452.6 / flow; gross gpm/acre = flow / area; net
//   depth = depth x efficiency/100 (the 452.6 converts acre-inches to gallons over minutes). Only the
//   generic sweeps drove it. The relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCenterPivotRuntime as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("800 gpm, 125 ac, 1.0 in, 85% eff -> 70.72 hr, 6.4 gpm/ac, 0.85 in net", () => {
  const r = compute({ system_flow_gpm: 800, area_acres: 125, target_depth_in: 1.0, efficiency_pct: 85 });
  assert.ok(near(r.hours, 125 * 1.0 * 452.6 / 800), "area x depth x 452.6 / flow = 70.72 hr");
  assert.ok(near(r.gross_gpm_per_acre, 800 / 125), "flow / area = 6.4 gpm/ac");
  assert.ok(near(r.net_depth_in, 1.0 * 85 / 100), "depth x eff = 0.85 in");
});

test("A deeper target runs proportionally longer", () => {
  const r = compute({ system_flow_gpm: 800, area_acres: 125, target_depth_in: 2.0, efficiency_pct: 85 });
  assert.ok(near(r.hours, 2 * (125 * 1.0 * 452.6 / 800)), "double the depth, double the hours");
});

test("Guards: a fraction in the percent field, non-positive flow/area/depth, efficiency over 100", () => {
  assert.ok(compute({ system_flow_gpm: 800, area_acres: 125, target_depth_in: 1.0, efficiency_pct: 0.85 }).error, "0.85 fraction refused");
  assert.ok(compute({ system_flow_gpm: 0, area_acres: 125, target_depth_in: 1.0 }).error, "zero flow refused");
  assert.ok(compute({ system_flow_gpm: 800, area_acres: 0, target_depth_in: 1.0 }).error, "zero area refused");
  assert.ok(compute({ system_flow_gpm: 800, area_acres: 125, target_depth_in: 1.0, efficiency_pct: 120 }).error, "eff > 100 refused");
});
