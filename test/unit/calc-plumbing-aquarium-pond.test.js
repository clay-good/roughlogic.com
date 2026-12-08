// spec-v2043 aquarium-volume and spec-v2044 pond-liner-size reference values,
// worked by hand from 231 cu in per gallon, 8.34 lb/gal, glass at 156 lb/cu ft,
// and the liner rule side + 2 x depth + 2 x overlap.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAquariumVolume, computePondLinerSize } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("aquarium-volume: a 48 x 13 x 21 in '55 gallon' tank holds 50.76 gal", () => {
  const r = computeAquariumVolume({ length_in: 48, width_in: 13, height_in: 21, glass_thickness_in: 0.25, freeboard_in: 1 });
  near(r.gallons, 47.5 * 12.5 * 19.75 / 231);
  near(r.nominal_gallons, 48 * 13 * 21 / 231);
  near(r.glass_lb, (156 + 498 + 129.6875) * 156 / 1728); // bottom + long sides + ends, cu in
  near(r.filled_lb, r.water_lb + r.glass_lb);
});

test("aquarium-volume: no glass and no gap gives the gross box volume", () => {
  const r = computeAquariumVolume({ length_in: 231, width_in: 1, height_in: 1, glass_thickness_in: 0, freeboard_in: 0 });
  near(r.gallons, 1);
  near(r.water_lb, 8.34);
  near(r.glass_lb, 0);
});

test("pond-liner-size: 10 x 8 x 2 ft with 1 ft overlap is 16 x 14 ft", () => {
  const r = computePondLinerSize({ pond_length_ft: 10, pond_width_ft: 8, max_depth_ft: 2, overlap_ft: 1 });
  near(r.liner_length_ft, 16);
  near(r.liner_width_ft, 14);
  near(r.liner_area_sqft, 224);
});
