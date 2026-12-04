// FEMA US&R vertical shore capacity: value-pin (calc-usar.js).
//
// computeUsrVerticalShoreCapacity: the field-reduced column design in the US&R guides. The allowable stress is
//   the Euler shape, Fa = 480,000 / (L/D)^2 psi, capped at 1,100 psi (compression parallel to grain) for short
//   posts; the cap governs below L/D ~= 20.9. Slenderness L/D uses the shore height (header + sole counted), not
//   the cut length. Species applies as a factor (DF 1.00). Lateral bracing is 2% of the vertical capacity, 10%
//   where aftershocks are expected. Expected values authored from the published formula, not read from the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeUsrVerticalShoreCapacity as compute } from "../../calc-usar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4x4 DF posts, 10 ft shore, three posts, 12,000 lb load, aftershock", () => {
  const r = compute({ shore_height_ft: 10, post_size: "4x4", posts: 3, species: "df", load_per_shore_lb: 12000, aftershock_expected: "yes" });
  assert.ok(near(r.slenderness_ld, 10 * 12 / 3.5), "L/D on the shore height and 3.5 in actual = 34.29");
  assert.ok(near(r.euler_psi, 480000 / (34.285714285714285 ** 2)), "Fa = 480,000 / (L/D)^2 = 408.33 psi");
  assert.ok(near(r.fa_psi, 408.33333333333337), "below the 1,100 psi cap, so Euler governs");
  assert.equal(r.cap_governs, false, "slender post, the cap does not govern");
  assert.ok(near(r.post_area_sqin, 3.5 * 3.5), "actual area 12.25 sq in");
  assert.ok(near(r.load_per_post_lb, 408.33333333333337 * 12.25), "Fa x area");
  assert.ok(near(r.species_factor, 1), "DF = 1.00");
  assert.ok(near(r.shore_capacity_lb, 3 * (408.33333333333337 * 12.25) * 1), "three posts -> 15,006 lb");
  assert.ok(near(r.load_ratio, 12000 / (3 * 408.33333333333337 * 12.25)), "0.800 demand/capacity");
  assert.equal(r.passes, true, "capacity covers the load");
  assert.equal(r.ld_over_25, true, "L/D 34 > 25: can buckle without audible warning");
  assert.ok(near(r.bracing_required_lb, 0.10 * r.shore_capacity_lb), "aftershock -> 10% lateral bracing");
  assert.ok(near(r.bracing_min_lb, 0.02 * r.shore_capacity_lb), "2% minimum lateral bracing");
});

test("a short stout post is capped at 1,100 psi compression parallel to grain", () => {
  const r = compute({ shore_height_ft: 4, post_size: "6x6", posts: 1, species: "df", load_per_shore_lb: 1000, aftershock_expected: "no" });
  assert.ok(near(r.slenderness_ld, 4 * 12 / 5.5), "L/D = 8.7, well below 20.9");
  assert.ok(near(r.fa_psi, 1100), "the 1,100 psi cap governs");
  assert.equal(r.cap_governs, true);
  assert.ok(near(r.load_per_post_lb, 1100 * 5.5 * 5.5), "capped stress x 6x6 actual area");
});

test("beyond L/D 50 the post is not permitted", () => {
  const r = compute({ shore_height_ft: 16, post_size: "4x4", posts: 2, species: "df", load_per_shore_lb: 1000 });
  assert.ok(r.error && /50/.test(r.error), "16 ft / 3.5 in = L/D 54.9 > 50");
});
