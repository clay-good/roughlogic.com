// Anhydrous ammonia product rate from target nitrogen: value-pin (calc-farmproduction.js).
//
// computeAnhydrousAmmoniaRate: anhydrous is 82-0-0, so product lb/acre = target N / 0.82; gal/acre =
//   lb / 5.15 lb/gal; acres per tank = tank gal / (gal/acre). Only the generic sweeps drove it. The
//   relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAnhydrousAmmoniaRate as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("180 lb N/acre, 1000 gal tank -> 219.5 lb/acre (42.6 gal), 23.5 acres/tank", () => {
  const r = compute({ n_target_lb_per_ac: 180, tank_gal: 1000 });
  assert.ok(near(r.product_lb_per_ac, 180 / 0.82), "N / 0.82 (82-0-0) = 219.5 lb/acre");
  assert.ok(near(r.product_gal_per_ac, (180 / 0.82) / 5.15), "lb / 5.15 density = 42.6 gal/acre");
  assert.ok(near(r.acres_per_tank, 1000 / r.product_gal_per_ac), "tank / gal-per-acre = 23.5 acres");
});

test("Zero tank skips the coverage (null)", () => {
  const r = compute({ n_target_lb_per_ac: 180, tank_gal: 0 });
  assert.equal(r.acres_per_tank, null, "no tank -> null");
});

test("Guards: non-positive target N, negative tank", () => {
  assert.ok(compute({ n_target_lb_per_ac: 0, tank_gal: 1000 }).error, "zero target refused");
  assert.ok(compute({ n_target_lb_per_ac: 180, tank_gal: -1 }).error, "negative tank refused");
});
