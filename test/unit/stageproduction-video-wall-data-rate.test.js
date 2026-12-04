// LED wall data rate and processor port count: value-pin (calc-stageproduction.js).
//
// computeVideoWallDataRate: pixels = w h; rate = pixels x bit_depth x 3 x refresh / 1e9 Gbps;
//   ports = ceil(pixels / pixels_per_port). Only the generic sweeps drove it. Values authored from the
//   pixel budget, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVideoWallDataRate as compute } from "../../calc-stageproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3840 x 2160 wall, 8-bit, 60 Hz, 650k px/port", () => {
  const r = compute({ width_px: 3840, height_px: 2160, bit_depth: 8, refresh_hz: 60, pixels_per_port: 650000 });
  assert.ok(near(r.total_pixels, 3840 * 2160), "8,294,400 pixels");
  assert.ok(near(r.data_rate_gbps, 3840 * 2160 * 8 * 3 * 60 / 1e9), "11.94 Gbps (3 channels)");
  assert.equal(r.ports_needed, Math.ceil(3840 * 2160 / 650000 - 1e-9), "13 ports");
  assert.ok(near(r.spare_pixels, 13 * 650000 - 3840 * 2160), "155,600 spare on the last port");
});

test("Guards: bit depth per pixel not per channel, non-positive size", () => {
  assert.ok(compute({ width_px: 3840, height_px: 2160, bit_depth: 24 }).error, "per channel, not 24");
  assert.ok(compute({ width_px: 0, height_px: 2160 }).error, "size positive");
});
