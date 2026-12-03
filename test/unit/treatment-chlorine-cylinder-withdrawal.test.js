// Chlorine gas withdrawal ceiling (latent-heat limit): value-pin (calc-treatment.js).
//
// computeChlorineCylinderWithdrawal: the per-container gas withdrawal ceiling is temperature-derated
//   linearly from the -29 F boiling point to the 70 F reference, derate = clamp((T + 29)/99, 0..1),
//   per-container = base x derate (40 lb/day cylinder, 400 lb/day ton at 70 F); containers =
//   ceil(feed / per-container). Only the generic sweeps drove it. The derate and the base ceilings
//   are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChlorineCylinderWithdrawal } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 lb/day, 150 lb cylinder at 70 F -> 40 lb/day ceiling, 3 cylinders", () => {
  const r = computeChlorineCylinderWithdrawal({ feed_rate_lb_day: 100, container_type: "cylinder", room_temp_f: 70 });
  assert.ok(near(r.derate, 1), "derate = 1 at the 70 F reference");
  assert.equal(r.per_container_lb_day, 40, "cylinder base 40 lb/day x derate");
  assert.equal(r.containers, 3, "ceil(100 / 40)");
  assert.ok(near(r.per_container_draw, 100 / 3));
});

test("A 1-ton container carries the 400 lb/day base", () => {
  const r = computeChlorineCylinderWithdrawal({ feed_rate_lb_day: 500, container_type: "ton", room_temp_f: 70 });
  assert.equal(r.per_container_lb_day, 400, "ton base 400 lb/day");
  assert.equal(r.containers, 2, "ceil(500 / 400)");
});

test("A cold room derates the ceiling linearly from -29 F to 70 F", () => {
  const r = computeChlorineCylinderWithdrawal({ feed_rate_lb_day: 100, container_type: "cylinder", room_temp_f: 20 });
  assert.ok(near(r.derate, (20 + 29) / 99), "derate = (T + 29)/99");
  assert.ok(near(r.per_container_lb_day, 40 * (20 + 29) / 99), "~19.8 lb/day at 20 F");
  assert.ok(r.containers > 3, "a colder room needs more cylinders for the same feed");
});

test("Guards: missing temp, non-positive feed, bad container type, temp below the vaporization limit", () => {
  assert.ok(computeChlorineCylinderWithdrawal({ feed_rate_lb_day: 100, room_temp_f: null }).error, "missing temp refused");
  assert.ok(computeChlorineCylinderWithdrawal({ feed_rate_lb_day: 0, room_temp_f: 70 }).error, "zero feed refused");
  assert.ok(computeChlorineCylinderWithdrawal({ feed_rate_lb_day: 100, container_type: "drum", room_temp_f: 70 }).error, "bad container refused");
  assert.ok(computeChlorineCylinderWithdrawal({ feed_rate_lb_day: 100, container_type: "cylinder", room_temp_f: -40 }).error, "too cold to vaporize refused");
});
