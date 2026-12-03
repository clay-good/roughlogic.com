// Forklift capacity derate for a longer load center (moment ratio): value-pin (calc-rigging.js).
//
// computeForkliftCapacityDerate: a load center beyond the rated one derates the truck by the moment ratio,
//   net = min(rated, rated x rated_lc / actual_lc) -- a SHORTER load center never raises capacity above the
//   plate. margin = (net - load)/net. Only the generic sweeps drove it. The derate is authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeForkliftCapacityDerate } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5000 lb at 24 in rated, 36 in actual load center -> 3333 lb net, 3000 lb load passes", () => {
  const r = computeForkliftCapacityDerate({ rated_cap_lb: 5000, rated_lc_in: 24, actual_lc_in: 36, load_lb: 3000 });
  assert.ok(near(r.net_capacity_lb, 5000 * 24 / 36), "net = rated x rated_lc / actual_lc");
  assert.ok(near(r.net_capacity_lb, 3333.3333333333335));
  assert.ok(near(r.margin_pct, (r.net_capacity_lb - 3000) / r.net_capacity_lb * 100), "margin = (net - load)/net");
  assert.ok(near(r.margin_pct, 10, 1e-9));
  assert.equal(r.pass, true);
});

test("A shorter-than-rated load center is capped at the plate, never above it", () => {
  const r = computeForkliftCapacityDerate({ rated_cap_lb: 5000, rated_lc_in: 24, actual_lc_in: 12, load_lb: 9000 });
  assert.equal(r.net_capacity_lb, 5000, "the plate is the ceiling; a 12 in LC does not give 10,000 lb");
  assert.equal(r.pass, false, "a 9000 lb load still fails the 5000 lb plate");
});

test("The derate is the moment ratio: double the load center, halve the capacity", () => {
  const r = computeForkliftCapacityDerate({ rated_cap_lb: 5000, rated_lc_in: 24, actual_lc_in: 48, load_lb: 1000 });
  assert.ok(near(r.net_capacity_lb, 2500), "48 in is twice 24 in -> half capacity");
});

test("Guards: non-positive rated capacity, load centers, load", () => {
  assert.ok(computeForkliftCapacityDerate({ rated_cap_lb: 0, actual_lc_in: 36, load_lb: 3000 }).error, "zero rated cap refused");
  assert.ok(computeForkliftCapacityDerate({ rated_cap_lb: 5000, actual_lc_in: 0, load_lb: 3000 }).error, "zero actual LC refused");
  assert.ok(computeForkliftCapacityDerate({ rated_cap_lb: 5000, actual_lc_in: 36, load_lb: 0 }).error, "zero load refused");
});
