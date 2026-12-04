// Blast powder factor: value-pin (calc-mining.js).
//
// computeBlastPowderFactor: column charge in a vertical production hole. Loading density =
//   (pi/4) d_ft^2 x 62.4 x SG; charge length = bench + subdrill - stemming; powder factor =
//   charge weight / rock tons, rock tons = burden x spacing x bench x density / 2000 (USBM blast
//   design). Only the generic sweeps drove it. Values authored from the relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBlastPowderFactor as compute } from "../../calc-mining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8x10 pattern, 30 ft bench, 3.5 in hole, SG 1.25, 165 pcf rock", () => {
  const r = compute({ burden_ft: 8, spacing_ft: 10, bench_height_ft: 30, hole_diameter_in: 3.5, subdrill_ft: 2.4, stemming_ft: 5.6, explosive_sg: 1.25, rock_density_pcf: 165, hole_count: 40 });
  // loading density = (pi/4)(3.5/12)^2 x 62.4 x 1.25
  const dft = 3.5 / 12;
  const ld = (Math.PI / 4) * dft * dft * 62.4 * 1.25;
  assert.ok(near(r.loading_density_lb_per_ft, ld), "5.21 lb/ft");
  assert.ok(near(r.charge_length_ft, 30 + 2.4 - 5.6), "26.8 ft column");
  assert.ok(near(r.charge_weight_lb, (30 + 2.4 - 5.6) * ld), "139.7 lb per hole = column x loading density");
  assert.ok(near(r.hole_depth_ft, 30 + 2.4), "32.4 ft depth");
  assert.ok(near(r.rock_volume_cuft, 8 * 10 * 30), "2400 cu ft per hole");
  assert.ok(near(r.rock_tons_per_hole, 8 * 10 * 30 * 165 / 2000), "198 tons per hole");
  assert.ok(near(r.powder_factor_lb_per_ton, r.charge_weight_lb / r.rock_tons_per_hole), "ratio");
  assert.ok(near(r.total_explosive_lb, r.charge_weight_lb * 40), "40 holes");
});

test("Powder factor per cy = charge weight / rock volume in cy", () => {
  const r = compute({ burden_ft: 8, spacing_ft: 10, bench_height_ft: 30, hole_diameter_in: 3.5, subdrill_ft: 2.4, stemming_ft: 5.6, explosive_sg: 1.25, rock_density_pcf: 165, hole_count: 1 });
  assert.ok(near(r.rock_volume_cy, 2400 / 27), "88.9 cy");
  assert.ok(near(r.powder_factor_lb_per_cy, r.charge_weight_lb / r.rock_volume_cy), "lb per cy");
});

test("Guards: non-positive geometry", () => {
  assert.ok(compute({ burden_ft: 0, spacing_ft: 10, bench_height_ft: 30, hole_diameter_in: 3.5, subdrill_ft: 2.4, stemming_ft: 5.6, rock_density_pcf: 165 }).error, "burden positive");
  assert.ok(compute({ burden_ft: 8, spacing_ft: 10, bench_height_ft: 30, hole_diameter_in: 0, subdrill_ft: 2.4, stemming_ft: 5.6, rock_density_pcf: 165 }).error, "diameter positive");
});
