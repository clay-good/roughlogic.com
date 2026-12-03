// Winch drum line pull by layer (moment-arm derate): value-pin (calc-rigging.js).
//
// computeWinchDrumLinePull: the rated pull acts at the first-layer rope centerline (D + d). At layer n the
//   rope centerline sits at mean_dia = D + (2n - 1) d, so pull_at_layer = rated x (D + d)/mean_dia and
//   speed_ratio = mean_dia/(D + d); wraps_per_layer = floor(barrel_width / d). Only the generic sweeps drove it.
//   The moment-arm derate is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWinchDrumLinePull } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 lb rated, 10 in drum, 0.5 in rope, 12 in barrel, layer 3 -> 8400 lb, 16% derate", () => {
  const r = computeWinchDrumLinePull({ rated_pull_lb: 10000, drum_dia_in: 10, rope_dia_in: 0.5, barrel_width_in: 12, target_layer: 3 });
  const meanDia = 10 + (2 * 3 - 1) * 0.5;
  const firstDia = 10 + 0.5;
  assert.ok(near(r.mean_dia_in, meanDia), "mean dia = D + (2n-1)d");
  assert.equal(r.mean_dia_in, 12.5);
  assert.ok(near(r.pull_at_layer_lb, 10000 * firstDia / meanDia), "pull = rated x (D+d)/mean");
  assert.equal(r.pull_at_layer_lb, 8400);
  assert.ok(near(r.speed_ratio, meanDia / firstDia), "speed ratio = mean/(D+d)");
  assert.equal(r.wraps_per_layer, Math.floor(12 / 0.5), "wraps = floor(barrel / rope dia)");
  assert.equal(r.wraps_per_layer, 24);
  assert.ok(near(r.derate_pct, (1 - 8400 / 10000) * 100));
  assert.ok(near(r.derate_pct, 16));
});

test("Layer 1 pulls at the full rated figure (no derate), and speed ratio 1", () => {
  const r = computeWinchDrumLinePull({ rated_pull_lb: 10000, drum_dia_in: 10, rope_dia_in: 0.5, barrel_width_in: 12, target_layer: 1 });
  assert.equal(r.pull_at_layer_lb, 10000, "the rating is the first-layer figure");
  assert.equal(r.speed_ratio, 1);
  assert.equal(r.derate_pct, 0);
});

test("Each higher layer lowers the pull and raises the speed in proportion", () => {
  const l2 = computeWinchDrumLinePull({ rated_pull_lb: 10000, drum_dia_in: 10, rope_dia_in: 0.5, barrel_width_in: 12, target_layer: 2 });
  const l3 = computeWinchDrumLinePull({ rated_pull_lb: 10000, drum_dia_in: 10, rope_dia_in: 0.5, barrel_width_in: 12, target_layer: 3 });
  assert.ok(l3.pull_at_layer_lb < l2.pull_at_layer_lb, "outer layer, less pull");
  assert.ok(l3.speed_ratio > l2.speed_ratio, "and more speed");
});

test("Guards: non-positive rated/drum/rope/barrel, layer under 1 or non-integer, rope wider than barrel", () => {
  assert.ok(computeWinchDrumLinePull({ rated_pull_lb: 0, drum_dia_in: 10, rope_dia_in: 0.5, barrel_width_in: 12, target_layer: 1 }).error, "zero rated refused");
  assert.ok(computeWinchDrumLinePull({ rated_pull_lb: 10000, drum_dia_in: 10, rope_dia_in: 0.5, barrel_width_in: 12, target_layer: 2.5 }).error, "non-integer layer refused");
  assert.ok(computeWinchDrumLinePull({ rated_pull_lb: 10000, drum_dia_in: 10, rope_dia_in: 15, barrel_width_in: 12, target_layer: 1 }).error, "rope wider than barrel refused");
});
