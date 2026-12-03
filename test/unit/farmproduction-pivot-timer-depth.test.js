// Center-pivot percent-timer to depth: value-pin (calc-farmproduction.js).
//
// computePivotTimerDepth: revolution = T100 x 100 / timer%; depth = flow x revolution / (452.6 x
//   area); pass days = revolution / 24. Depth is inversely proportional to the timer. Only the generic
//   sweeps drove it. The relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePivotTimerDepth as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("800 gpm, 125 ac, 20 hr full-speed, 50% timer -> 40 hr rev, 0.566 in, 1.67 days", () => {
  const r = compute({ system_flow_gpm: 800, area_acres: 125, revolution_100_hr: 20, timer_pct: 50 });
  assert.ok(near(r.revolution_hr, 20 * 100 / 50), "T100 x 100 / timer = 40 hr");
  assert.ok(near(r.depth_in, 800 * 40 / (452.6 * 125)), "flow x rev / (452.6 area) = 0.566 in");
  assert.ok(near(r.pass_days, 40 / 24), "rev / 24 = 1.67 days");
});

test("Halving the timer doubles the depth (inverse relation)", () => {
  const full = compute({ system_flow_gpm: 800, area_acres: 125, revolution_100_hr: 20, timer_pct: 100 });
  const half = compute({ system_flow_gpm: 800, area_acres: 125, revolution_100_hr: 20, timer_pct: 50 });
  assert.ok(near(half.depth_in, 2 * full.depth_in), "50% timer applies twice the depth of 100%");
});

test("Guards: non-positive flow/area/T100, timer out of (0,100]", () => {
  assert.ok(compute({ system_flow_gpm: 0, area_acres: 125, revolution_100_hr: 20, timer_pct: 50 }).error, "zero flow refused");
  assert.ok(compute({ system_flow_gpm: 800, area_acres: 0, revolution_100_hr: 20, timer_pct: 50 }).error, "zero area refused");
  assert.ok(compute({ system_flow_gpm: 800, area_acres: 125, revolution_100_hr: 0, timer_pct: 50 }).error, "zero T100 refused");
  assert.ok(compute({ system_flow_gpm: 800, area_acres: 125, revolution_100_hr: 20, timer_pct: 150 }).error, "timer > 100 refused");
});
