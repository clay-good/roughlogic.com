// Windrow (elongated) stockpile volume: value-pin (calc-construction.js).
//
// computeWindrowStockpileVolume models a windrow as a triangular prism (the
// straight ridge run) plus two tapered ends that together make one full cone:
// radius = width/2, height = radius x tan(repose), triangular cross-section
// = 1/2 x width x height, prism = cross-section x ridge length, ends = 1/3 pi r^2 h,
// volume = prism + ends, with volume/27 cubic yards and volume x density / 2000
// tons. Only the generic sweeps drove it. These are the solid-geometry formulas,
// authored here from first principles, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindrowStockpileVolume } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const w = 20, L = 50, rep = 37, den = 100;
const r = w / 2;
const h = r * Math.tan((rep * Math.PI) / 180);

test("Height rises to the repose slope: h = (width/2) tan(repose)", () => {
  const res = computeWindrowStockpileVolume({ base_width_ft: 20, ridge_length_ft: 50, repose_angle_deg: 37, density_pcf: 100 });
  assert.ok(near(res.radius_ft, 10), "radius = width/2 = 10 ft");
  assert.ok(near(res.height_ft, 10 * Math.tan((37 * Math.PI) / 180)), "h = 10 tan(37 deg)");
  assert.ok(near(res.height_ft, 7.535540501027942), "~7.54 ft");
});

test("Triangular cross-section = 1/2 width height", () => {
  const res = computeWindrowStockpileVolume({ base_width_ft: 20, ridge_length_ft: 50, repose_angle_deg: 37, density_pcf: 100 });
  assert.ok(near(res.cross_section_ft2, 0.5 * 20 * h), "1/2 x width x height");
  assert.ok(near(res.cross_section_ft2, 75.35540501027941), "~75.4 ft^2");
});

test("Volume = triangular prism (cross-section x ridge) + one full cone of ends", () => {
  const res = computeWindrowStockpileVolume({ base_width_ft: 20, ridge_length_ft: 50, repose_angle_deg: 37, density_pcf: 100 });
  assert.ok(near(res.prism_ft3, (0.5 * 20 * h) * 50), "prism = cross-section x 50 ft");
  assert.ok(near(res.ends_ft3, (1 / 3) * Math.PI * r * r * h), "ends = 1/3 pi r^2 h (two half-cones)");
  assert.ok(near(res.volume_ft3, res.prism_ft3 + res.ends_ft3), "volume = prism + ends");
  assert.ok(near(res.volume_ft3, 4556.890206475895), "~4,557 ft^3");
});

test("Cubic yards = volume/27; tons = volume x density / 2000", () => {
  const res = computeWindrowStockpileVolume({ base_width_ft: 20, ridge_length_ft: 50, repose_angle_deg: 37, density_pcf: 100 });
  assert.ok(near(res.volume_cy, res.volume_ft3 / 27), "27 ft^3 per cubic yard");
  assert.ok(near(res.volume_cy, 168.77371135095908), "~168.8 cy");
  assert.ok(near(res.tons, (res.volume_ft3 * 100) / 2000), "tons at 100 pcf / 2000");
  assert.ok(near(res.tons, 227.84451032379474), "~227.8 tons");
});

test("Zero ridge length collapses the windrow to the conical stockpile", () => {
  const res = computeWindrowStockpileVolume({ base_width_ft: 20, ridge_length_ft: 0, repose_angle_deg: 37, density_pcf: 100 });
  assert.ok(near(res.prism_ft3, 0), "no straight run");
  assert.ok(near(res.volume_ft3, (1 / 3) * Math.PI * r * r * h), "volume = one cone");
  assert.ok(near(res.volume_ft3, 789.1199559619243), "~789 ft^3 cone");
});

test("A steeper repose angle builds a taller, larger pile", () => {
  const flat = computeWindrowStockpileVolume({ base_width_ft: 20, ridge_length_ft: 50, repose_angle_deg: 30, density_pcf: 100 });
  const steep = computeWindrowStockpileVolume({ base_width_ft: 20, ridge_length_ft: 50, repose_angle_deg: 40, density_pcf: 100 });
  assert.ok(steep.height_ft > flat.height_ft, "40 deg is taller than 30 deg");
  assert.ok(steep.volume_ft3 > flat.volume_ft3, "and holds more");
  // Height is directly the tangent ratio, independent of the volume anchors.
  assert.ok(near(steep.height_ft / flat.height_ft, Math.tan(40 * Math.PI / 180) / Math.tan(30 * Math.PI / 180)), "height ratio = tan ratio");
});

test("Non-positive and out-of-range inputs are refused", () => {
  assert.ok(computeWindrowStockpileVolume({ base_width_ft: 0, ridge_length_ft: 50 }).error, "zero width refused");
  assert.ok(computeWindrowStockpileVolume({ base_width_ft: 20, ridge_length_ft: -5 }).error, "negative ridge refused");
  assert.ok(computeWindrowStockpileVolume({ base_width_ft: 20, ridge_length_ft: 50, density_pcf: 0 }).error, "zero density refused");
  assert.ok(computeWindrowStockpileVolume({ base_width_ft: 20, ridge_length_ft: 50, repose_angle_deg: 90 }).error, "90 deg repose refused");
  assert.ok(computeWindrowStockpileVolume({ base_width_ft: 20, ridge_length_ft: 50, repose_angle_deg: 0 }).error, "zero repose refused");
});
