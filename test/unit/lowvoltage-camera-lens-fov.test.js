// Camera lens FOV and pixel density: value-pin (calc-lowvoltage.js).
//
// computeCameraLensFov: IEC 62676-4 DORI. FOV = 2 atan(sensor / (2 focal)); scene width =
//   distance x sensor / focal; pixel density ppf = h_pixels / scene width. DORI bands Detect 8 /
//   Observe 19 / Recognize 38 / Identify 76 ppf. Only the generic sweeps drove it. Values authored
//   from the DORI geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCameraLensFov as compute } from "../../calc-lowvoltage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5.37 mm sensor, 4 mm lens, 30 ft, 1920 px", () => {
  const r = compute({ sensor_width_mm: 5.37, focal_length_mm: 4, distance_ft: 30, h_pixels: 1920 });
  assert.ok(near(r.fov_deg, 2 * Math.atan(5.37 / (2 * 4)) * 180 / Math.PI), "67.7 deg");
  assert.ok(near(r.scene_ft, 30 * 5.37 / 4), "40.3 ft scene");
  assert.ok(near(r.ppf, 1920 / (30 * 5.37 / 4)), "47.7 ppf");
  assert.equal(r.dori, "Recognize (>= 38 ppf)", "47.7 ppf is Recognize");
});

test("Scene width grows linearly with distance, ppf falls", () => {
  const a = compute({ sensor_width_mm: 5.37, focal_length_mm: 4, distance_ft: 30, h_pixels: 1920 });
  const b = compute({ sensor_width_mm: 5.37, focal_length_mm: 4, distance_ft: 60, h_pixels: 1920 });
  assert.ok(near(b.scene_ft, 2 * a.scene_ft), "double distance, double scene");
  assert.ok(near(b.ppf, a.ppf / 2), "half the pixel density");
});

test("Guards: non-positive focal length, distance", () => {
  assert.ok(compute({ sensor_width_mm: 5.37, focal_length_mm: 0, distance_ft: 30, h_pixels: 1920 }).error, "focal positive");
  assert.ok(compute({ sensor_width_mm: 5.37, focal_length_mm: 4, distance_ft: 0, h_pixels: 1920 }).error, "distance positive");
});
