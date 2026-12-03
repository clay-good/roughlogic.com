// Sailboat performance ratios (SA/D and DLR): value-pin (calc-mechanic.js).
//
// computeSailboatPerformanceRatios:
//   SA/D = sail_area / (displacement/64)^(2/3)   (64 pcf seawater)
//   DLR  = (displacement/2240) / (0.01 x LWL)^3  (long tons; LWL in hundreds of feet)
// Only the generic sweeps drove it. The /64 seawater volume, the 2/3 power, the /2240 long
// ton, and the (0.01 LWL)^3 are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSailboatPerformanceRatios } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("500 sq ft, 10,000 lb, 30 ft LWL -> SA/D 17.2 (moderate), DLR 165 (light)", () => {
  const r = computeSailboatPerformanceRatios({ sail_area_sqft: 500, displacement_lb: 10000, lwl_ft: 30 });
  assert.ok(near(r.sa_d_ratio, 500 / Math.pow(10000 / 64, 2 / 3)), "SA/D = SA / (disp/64)^(2/3)");
  assert.ok(near(r.sa_d_ratio, 17.235477520255074));
  assert.ok(near(r.dl_ratio, (10000 / 2240) / Math.pow(0.01 * 30, 3)), "DLR = (disp/2240) / (0.01 LWL)^3");
  assert.ok(near(r.dl_ratio, 165.34391534391537));
  assert.equal(r.sa_d_class, "moderate cruiser");
  assert.equal(r.dl_class, "light");
});

test("A bigger rig on a lighter hull raises SA/D into the performance class", () => {
  const cruiser = computeSailboatPerformanceRatios({ sail_area_sqft: 500, displacement_lb: 10000, lwl_ft: 30 });
  const racer = computeSailboatPerformanceRatios({ sail_area_sqft: 800, displacement_lb: 7000, lwl_ft: 30 });
  assert.ok(racer.sa_d_ratio > cruiser.sa_d_ratio, "more sail, less weight -> higher SA/D");
  assert.equal(racer.sa_d_class, "performance / racer");
});

test("A heavier boat on a shorter waterline raises DLR into the heavy class", () => {
  const light = computeSailboatPerformanceRatios({ sail_area_sqft: 500, displacement_lb: 10000, lwl_ft: 30 });
  const heavy = computeSailboatPerformanceRatios({ sail_area_sqft: 500, displacement_lb: 24000, lwl_ft: 26 });
  assert.ok(heavy.dl_ratio > light.dl_ratio, "more displacement, shorter LWL -> higher DLR");
  assert.equal(heavy.dl_class, "heavy displacement");
});

test("Guards: non-positive sail area, displacement, or waterline", () => {
  assert.ok(computeSailboatPerformanceRatios({ sail_area_sqft: 0, displacement_lb: 10000, lwl_ft: 30 }).error, "zero sail area refused");
  assert.ok(computeSailboatPerformanceRatios({ sail_area_sqft: 500, displacement_lb: 0, lwl_ft: 30 }).error, "zero displacement refused");
  assert.ok(computeSailboatPerformanceRatios({ sail_area_sqft: 500, displacement_lb: 10000, lwl_ft: 0 }).error, "zero waterline refused");
});
