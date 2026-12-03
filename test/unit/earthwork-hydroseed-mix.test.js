// Hydroseed slurry mix and tank loads: value-pin (calc-earthwork.js).
//
// computeHydroseedMix: each component pounds = area (ac) x its rate (lb/ac); total solids = seed +
//   mulch + tackifier; tanks = ceil(total / (tank gal x max solids loading lb/gal)). Only the generic
//   sweeps drove it. The per-acre build-up and the agitation-limited loading are authored here, not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydroseedMix } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 ac, 5/2000/50 lb/ac, 3000 gal tank at 0.4 lb/gal -> 4110 lb solids, 4 tanks", () => {
  const r = computeHydroseedMix({ area_ac: 2, seed_rate_lb_ac: 5, mulch_rate_lb_ac: 2000, tackifier_rate_lb_ac: 50, tank_gal: 3000, max_load_lb_per_gal: 0.4 });
  assert.equal(r.seed_lb, 10, "area x seed rate");
  assert.equal(r.mulch_lb, 4000, "area x mulch rate");
  assert.equal(r.tackifier_lb, 100, "area x tackifier rate");
  assert.equal(r.total_solids_lb, 4110, "sum of the three");
  assert.equal(r.tanks, 4, "ceil(4110 / (3000 x 0.4)) = ceil(3.425)");
});

test("Solids are linear in area; a higher mulch rate needs more tanks", () => {
  const base = computeHydroseedMix({ area_ac: 2, mulch_rate_lb_ac: 2000 });
  const dbl = computeHydroseedMix({ area_ac: 4, mulch_rate_lb_ac: 2000 });
  assert.ok(near(dbl.total_solids_lb, base.total_solids_lb * 2), "twice the area, twice the solids");
  const bfm = computeHydroseedMix({ area_ac: 2, mulch_rate_lb_ac: 3500 });
  assert.ok(bfm.tanks >= base.tanks, "a bonded fiber matrix needs at least as many tanks");
});

test("Guards: non-positive area/tank/loading, negative component rate", () => {
  assert.ok(computeHydroseedMix({ area_ac: 0 }).error, "zero area refused");
  assert.ok(computeHydroseedMix({ area_ac: 2, tank_gal: 0 }).error, "zero tank refused");
  assert.ok(computeHydroseedMix({ area_ac: 2, max_load_lb_per_gal: 0 }).error, "zero loading refused");
  assert.ok(computeHydroseedMix({ area_ac: 2, seed_rate_lb_ac: -1 }).error, "negative seed rate refused");
});
