// Water softener sizing (NSF/ANSI 44): value-pin (calc-service.js).
//
// computeSoftenerSizing: compensated hardness = hardness + 4 x iron; daily gallons = people x use;
//   grain load = daily x compensated hardness; days between regen = floor(capacity/grain load); salt
//   default = capacity/2000; annual salt = salt x 365 / max(days, 1). Authored from the grain-load
//   method, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoftenerSizing as compute } from "../../calc-service.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4 people, 75 gal/day, 15 gpg, no iron, 30,000-grain resin", () => {
  const r = compute({ people: 4, use_per_cap: 75, hardness_gpg: 15, iron_ppm: 0, capacity: 30000 });
  assert.ok(near(r.comp_hardness, 15), "15 + 4 x 0");
  assert.ok(near(r.daily_gal, 300), "4 x 75");
  assert.ok(near(r.grain_load, 4500), "300 x 15");
  assert.equal(r.days_between, 6, "floor(30000/4500)");
  assert.ok(near(r.salt_per_regen, 15), "30000/2000 default");
  assert.ok(near(r.annual_salt, 15 * 365 / 6), "912.5 lb/yr");
});

test("Iron adds 4 gpg per ppm to the compensated hardness", () => {
  const r = compute({ people: 4, use_per_cap: 75, hardness_gpg: 15, iron_ppm: 2, capacity: 30000 });
  assert.ok(near(r.comp_hardness, 15 + 2 * 4), "23 gpg");
});

test("Guards: nonpositive occupancy, nonpositive capacity", () => {
  assert.ok(compute({ people: 0, hardness_gpg: 15, capacity: 30000 }).error, "people > 0");
  assert.ok(compute({ people: 4, hardness_gpg: 15, capacity: 0 }).error, "capacity > 0");
});
