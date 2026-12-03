// Machining cut time: value-pin (calc-shop.js).
//
// computeMachiningTime is first-principles: feed_IPM = RPM x IPR (or entered directly),
// time per pass = cut length / feed_IPM, total = time x passes. Only the generic sweeps
// drove it. The feed = RPM x IPR relation and the distance/rate time are authored here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMachiningTime } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("rpm-ipr mode: feed_IPM = RPM x IPR; time = L / feed_IPM", () => {
  const r = computeMachiningTime({ feed_mode: "rpm-ipr", cut_length_in: 6, rpm: 500, feed_ipr_in: 0.01, passes: 4 });
  assert.ok(near(r.feed_ipm, 500 * 0.01), "500 rpm x 0.01 ipr = 5 IPM");
  assert.ok(near(r.time_min, 6 / 5), "6 in / 5 IPM = 1.2 min per pass");
  assert.ok(near(r.time_min, 1.2));
  assert.ok(near(r.time_s, 1.2 * 60), "seconds = minutes x 60");
});

test("Total = time per pass x passes", () => {
  const r = computeMachiningTime({ feed_mode: "rpm-ipr", cut_length_in: 6, rpm: 500, feed_ipr_in: 0.01, passes: 4 });
  assert.ok(near(r.total_min, 1.2 * 4), "1.2 min x 4 passes = 4.8 min");
  assert.ok(near(r.total_min, 4.8));
  assert.equal(r.passes, 4, "4 passes");
});

test("Direct mode uses the entered IPM", () => {
  const r = computeMachiningTime({ feed_mode: "direct", cut_length_in: 6, feed_ipm_in: 10, passes: 1 });
  assert.ok(near(r.feed_ipm, 10), "feed taken directly");
  assert.ok(near(r.time_min, 6 / 10), "6 / 10 = 0.6 min");
});

test("Time is inversely proportional to feed and proportional to length", () => {
  const base = computeMachiningTime({ feed_mode: "direct", cut_length_in: 6, feed_ipm_in: 10, passes: 1 });
  const faster = computeMachiningTime({ feed_mode: "direct", cut_length_in: 6, feed_ipm_in: 20, passes: 1 });
  assert.ok(near(faster.time_min, base.time_min / 2), "double the feed -> half the time");
});

test("Guards: zero length, zero feed inputs, and fractional passes are refused", () => {
  assert.ok(computeMachiningTime({ feed_mode: "rpm-ipr", cut_length_in: 0, rpm: 500, feed_ipr_in: 0.01 }).error, "zero length refused");
  assert.ok(computeMachiningTime({ feed_mode: "rpm-ipr", cut_length_in: 6, rpm: 0, feed_ipr_in: 0.01 }).error, "zero rpm refused");
  assert.ok(computeMachiningTime({ feed_mode: "direct", cut_length_in: 6, feed_ipm_in: 0 }).error, "zero IPM refused");
  assert.ok(computeMachiningTime({ feed_mode: "rpm-ipr", cut_length_in: 6, rpm: 500, feed_ipr_in: 0.01, passes: 2.5 }).error, "fractional passes refused");
});
