// spec-v2041 heavy-object-floor-load reference: IRC 2024 Table R301.5 uniform
// live loads (40 psf decks, 30 psf sleeping rooms) and water at 8.34 lb/gal,
// worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeHeavyObjectFloorLoad } from "../../calc-construction.js";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("heavy-object-floor-load: a filled 7 x 7 hot tub with four people is 98.7 psf", () => {
  const r = computeHeavyObjectFloorLoad({ object_weight_lb: 800, water_gal: 400, people_count: 4, person_weight_lb: 175, footprint_length_ft: 7, footprint_width_ft: 7, live_load_psf: 40 });
  near(r.water_load_lb, 3336); // 400 x 8.34
  near(r.total_load_lb, 4836); // 800 + 3,336 + 700
  near(r.footprint_psf, 4836 / 49);
  assert.equal(r.within, false);
});

test("heavy-object-floor-load: a 1,200 lb load on 30 sq ft is exactly 40 psf, within", () => {
  const r = computeHeavyObjectFloorLoad({ object_weight_lb: 1200, water_gal: 0, people_count: 0, person_weight_lb: 0, footprint_length_ft: 6, footprint_width_ft: 5, live_load_psf: 40 });
  near(r.footprint_psf, 40);
  assert.equal(r.within, true);
});
