// Flood uplift on a slab or cover: value-pin (calc-floodfight.js).
//
// computeFloodUpliftCoverSlab: uplift psf = gamma x head; a slab resists with its own weight,
//   150 pcf concrete = 12.5 psf per inch; net = uplift - resisting; floating head = resisting /
//   gamma. Authored from hydrostatic uplift (FEMA P-55 / USACE Flood Fight Handbook), not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFloodUpliftCoverSlab as compute } from "../../calc-floodfight.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4 in slab, 4 ft fresh-water head, 100 ft2", () => {
  const r = compute({ element: "slab", head_ft: 4, water: "fresh", slab_thickness_in: 4, slab_area_sqft: 100 });
  assert.ok(near(r.resisting_psf, 150 * 4 / 12), "4 in concrete = 50 psf");
  assert.ok(near(r.uplift_psf, 62.4 * 4), "gamma x head = 249.6 psf");
  assert.ok(near(r.uplift_lb, 249.6 * 100), "24,960 lb over 100 ft2");
  assert.ok(near(r.net_psf, 249.6 - 50), "199.6 psf net uplift");
  assert.ok(near(r.floating_head_ft, 50 / 62.4), "a 4 in slab floats at ~0.8 ft of head");
  assert.equal(r.lifts, true);
});

test("a round cover carries its weight over its area", () => {
  const r = compute({ element: "cover", head_ft: 10, water: "fresh", cover_diameter_ft: 2, cover_weight_lb: 200 });
  assert.ok(near(r.area_sqft, Math.PI / 4 * 2 * 2), "pi/4 d^2");
  assert.ok(near(r.resisting_psf, 200 / (Math.PI / 4 * 4)), "weight / area");
});
