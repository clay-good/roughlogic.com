// FEMA US&R collapse floor load: value-pin (calc-usar.js).
//
// computeCollapseFloorLoad: the field load estimate a US&R Structures Specialist adds up for a shore under a
//   collapsed floor. Normal-weight concrete at 150 pcf is 12.5 psf per inch of slab; concrete/masonry rubble is
//   10 psf per inch of measured depth; the rescuer allowance is 10-15 psf. Load per shore = total psf x tributary
//   area (spacing x width); per post = that / posts. Expected values authored from the published unit weights,
//   not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCollapseFloorLoad as compute } from "../../calc-usar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6 in concrete slab, 12 in rubble, contents and partitions, rescuers; one floor", () => {
  const r = compute({ floor_type: "concrete", slab_thickness_in: 6, rubble_depth_in: 12, contents_psf: 20, partitions_psf: 10, rescuer_psf: 15, floors_bearing: 1, shore_spacing_ft: 8, tributary_width_ft: 4, posts_per_shore: 3 });
  assert.ok(near(r.self_weight_psf, 6 * 150 / 12), "normal concrete 12.5 psf per inch -> 75 psf");
  assert.ok(near(r.per_floor_psf, 75 + 20 + 10), "slab + contents + partitions");
  assert.ok(near(r.rubble_psf, 12 * 10), "rubble 10 psf per inch -> 120 psf");
  assert.ok(near(r.total_psf, 105 + 120 + 15), "floor + rubble + rescuer = 240 psf");
  assert.ok(near(r.tributary_area_sqft, 8 * 4), "spacing x width = 32 sqft");
  assert.ok(near(r.load_per_shore_lb, 240 * 32), "240 psf x 32 sqft = 7680 lb");
  assert.ok(near(r.load_per_post_lb, 7680 / 3), "per post = 2560 lb");
  assert.ok(near(r.rubble_share_pct, 100 * 120 / 240), "rubble is half the load");
  assert.equal(r.largest_component, "rubble", "rubble >= floor >= rescuer");
});

test("several collapsed floors each bring their own slab, contents, and partitions", () => {
  const r = compute({ floor_type: "concrete", slab_thickness_in: 6, contents_psf: 20, partitions_psf: 10, rubble_depth_in: 0, rescuer_psf: 15, floors_bearing: 3, shore_spacing_ft: 8, tributary_width_ft: 4, posts_per_shore: 3 });
  assert.ok(near(r.floor_psf, (75 + 20 + 10) * 3), "per-floor load times three floors");
  assert.ok(near(r.total_psf, 315 + 0 + 15), "three floors + rescuer");
  assert.equal(r.largest_component, "the floor itself", "floor now dominates");
});

test("a wood bare floor uses the published 10 psf self-weight, not a slab thickness", () => {
  const r = compute({ floor_type: "wood_bare", rubble_depth_in: 0, contents_psf: 0, partitions_psf: 0, rescuer_psf: 15, floors_bearing: 1, shore_spacing_ft: 8, tributary_width_ft: 4, posts_per_shore: 1 });
  assert.ok(near(r.self_weight_psf, 10), "wood_bare = 10 psf");
  assert.ok(near(r.total_psf, 10 + 15), "floor + rescuer = 25 psf");
});
