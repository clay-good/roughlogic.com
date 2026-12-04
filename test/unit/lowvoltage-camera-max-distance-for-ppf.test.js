// Camera max distance for a pixel density: value-pin (calc-lowvoltage.js).
//
// computeCameraMaxDistanceForPpf: inverse of IEC 62676-4 DORI density. From ppf = px x focal /
//   (distance x sensor), distance_max = px x focal / (target_ppf x sensor); scene = distance x
//   sensor / focal; FOV = 2 atan(sensor / (2 focal)) is fixed by the lens. Only the generic sweeps
//   drove it. Values authored from the DORI inverse, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCameraMaxDistanceForPpf as compute } from "../../calc-lowvoltage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5.37 mm sensor, 4 mm lens, 1920 px, 76 ppf Identify target", () => {
  const r = compute({ sensor_width_mm: 5.37, focal_length_mm: 4, h_pixels: 1920, target_ppf: 76 });
  assert.ok(near(r.max_distance_ft, 1920 * 4 / (76 * 5.37)), "18.8 ft");
  assert.ok(near(r.scene_ft, r.max_distance_ft * 5.37 / 4), "25.3 ft scene at that range");
  assert.ok(near(r.fov_deg, 2 * Math.atan(5.37 / (2 * 4)) * 180 / Math.PI), "67.7 deg fixed FOV");
  assert.equal(r.band, "Identify (>= 76 ppf)");
});

test("A looser target density reaches farther (inverse in ppf)", () => {
  const id = compute({ sensor_width_mm: 5.37, focal_length_mm: 4, h_pixels: 1920, target_ppf: 76 });
  const rec = compute({ sensor_width_mm: 5.37, focal_length_mm: 4, h_pixels: 1920, target_ppf: 38 });
  assert.ok(near(rec.max_distance_ft, 2 * id.max_distance_ft), "half the ppf, twice the distance");
});

test("Guards: non-positive resolution, target density", () => {
  assert.ok(compute({ sensor_width_mm: 5.37, focal_length_mm: 4, h_pixels: 0, target_ppf: 76 }).error, "pixels positive");
  assert.ok(compute({ sensor_width_mm: 5.37, focal_length_mm: 4, h_pixels: 1920, target_ppf: 0 }).error, "target ppf positive");
});
