// Drying time projection (constant-rate screen, IICRC S500): value-pin (calc-restoration.js).
//
// computeDryTimeProjection: remaining_pts = current_mc - goal_mc; days_to_goal = remaining/daily_drop
//   when the drop is positive, else null (not progressing). Requires current above goal.
// Only the generic sweeps drove it. The remaining/drop projection is authored here, not read from
// the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDryTimeProjection } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("28% now, 12% goal, 4 pts/day -> 16 pts remaining, 4 days", () => {
  const r = computeDryTimeProjection({ current_mc_pct: 28, goal_mc_pct: 12, daily_drop_pct: 4 });
  assert.equal(r.remaining_pts, 28 - 12, "remaining = current - goal");
  assert.equal(r.remaining_pts, 16);
  assert.ok(near(r.days_to_goal, 16 / 4), "days = remaining / daily drop");
  assert.equal(r.days_to_goal, 4);
  assert.equal(r.progressing, true);
});

test("A zero daily drop is 'not progressing' with a null projection", () => {
  const r = computeDryTimeProjection({ current_mc_pct: 28, goal_mc_pct: 12, daily_drop_pct: 0 });
  assert.equal(r.remaining_pts, 16, "still reports the points remaining");
  assert.equal(r.days_to_goal, null);
  assert.equal(r.progressing, false);
});

test("Time to goal is inverse in the daily drop rate", () => {
  const fast = computeDryTimeProjection({ current_mc_pct: 28, goal_mc_pct: 12, daily_drop_pct: 8 });
  const slow = computeDryTimeProjection({ current_mc_pct: 28, goal_mc_pct: 12, daily_drop_pct: 4 });
  assert.ok(near(slow.days_to_goal / fast.days_to_goal, 2), "half the daily drop, twice the days");
});

test("Guards: a goal at or above the current reading, and a negative goal", () => {
  assert.ok(computeDryTimeProjection({ current_mc_pct: 12, goal_mc_pct: 12, daily_drop_pct: 4 }).error, "goal equal to current refused");
  assert.ok(computeDryTimeProjection({ current_mc_pct: 10, goal_mc_pct: 12, daily_drop_pct: 4 }).error, "goal above current refused");
  assert.ok(computeDryTimeProjection({ current_mc_pct: 28, goal_mc_pct: -5, daily_drop_pct: 4 }).error, "negative goal refused");
});
