import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCommunityNoiseLdn } from "../../calc-airquality.js";

// Community-noise day-night level (Ldn) and CNEL. Expected values authored from
// the published energy-averaging definitions, NOT read from the code:
//   energy of a level  e(L) = 10^(L/10)
//   period energy      = activityHours*e(activity+penalty) + restHours*e(bg+penalty)
//   Ldn  = 10 log10( [day(0) + evening(0) + night(+10)] / 24 )
//   CNEL = 10 log10( [day(0) + evening(+4.77) + night(+10)] / 24 )
//   Leq24 (unpenalized) = 10 log10( [day(0) + evening(0) + night(0)] / 24 )
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const e = (L) => Math.pow(10, L / 10);

const A = 70, B = 45;
const INPUT = { activity_level_db: A, activity_hours_day: 8, activity_hours_evening: 2, activity_hours_night: 2, background_level_db: B, limit_ldn_db: 65 };
const pE = (h, ah, p) => ah * e(A + p) + (h - ah) * e(B + p);

test("Ldn folds evening into the unpenalized day, penalizes night by 10 dB", () => {
  const r = computeCommunityNoiseLdn(INPUT);
  const ldn = 10 * Math.log10((pE(12, 8, 0) + pE(3, 2, 0) + pE(9, 2, 10)) / 24);
  assert.ok(near(r.ldn_db, ldn));
  assert.ok(near(r.ldn_db, 71.00329911758342));
});

test("CNEL adds the 4.77 dB evening penalty on top of Ldn", () => {
  const r = computeCommunityNoiseLdn(INPUT);
  const cnel = 10 * Math.log10((pE(12, 8, 0) + pE(3, 2, 4.77) + pE(9, 2, 10)) / 24);
  assert.ok(near(r.cnel_db, cnel));
  assert.ok(near(r.cnel_db, 71.54345569967909));
  assert.ok(r.cnel_db > r.ldn_db); // evening penalty only raises it
});

test("Leq24 is the unpenalized 24-hour energy average", () => {
  const r = computeCommunityNoiseLdn(INPUT);
  const leq = 10 * Math.log10((pE(12, 8, 0) + pE(3, 2, 0) + pE(9, 2, 0)) / 24);
  assert.ok(near(r.leq24_db, leq));
  assert.ok(near(r.leq24_db, 67.00341197168703));
  assert.equal(r.total_activity_hours, 12);
  assert.equal(r.complies, false); // 71.0 > 65 dB limit
});

test("guards: positive activity level and the period-hour caps (12/3/9)", () => {
  assert.ok(computeCommunityNoiseLdn({ activity_level_db: 0 }).error);
  assert.ok(computeCommunityNoiseLdn({ activity_level_db: 70, activity_hours_day: 13 }).error);
  assert.ok(computeCommunityNoiseLdn({ activity_level_db: 70, activity_hours_evening: 4 }).error);
  assert.ok(computeCommunityNoiseLdn({ activity_level_db: 70, activity_hours_night: 10 }).error);
});
