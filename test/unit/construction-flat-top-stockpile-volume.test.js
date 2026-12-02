// Flat-top (frustum) stockpile volume: value-pin (calc-construction.js).
//
// computeFlatTopStockpileVolume is the truncated-cone geometry: the repose slope
// sets the height h = (base_radius - top_radius) * tan(repose), and the volume is the
// frustum (pi h / 3)(Rb^2 + Rb Rt + Rt^2), with tonnage = volume * density / 2000.
// At a top diameter of 0 it collapses to the sharp cone (1/3) pi Rb^2 h. Only the
// generic bounds sweeps drove it; no test pinned the values. These are the frustum
// relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlatTopStockpileVolume } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const tan = (deg) => Math.tan(deg * Math.PI / 180);

test("Example: 80 ft base, 20 ft flat top, 37 degree repose", () => {
  const r = computeFlatTopStockpileVolume({ base_diameter_ft: 80, top_diameter_ft: 20, repose_angle_deg: 37, density_pcf: 100 });
  const Rb = 40, Rt = 10;
  const h = (Rb - Rt) * tan(37);
  const v = (Math.PI * h / 3) * (Rb * Rb + Rb * Rt + Rt * Rt);
  assert.ok(near(r.height_ft, h), "h = (Rb - Rt) tan(repose)");
  assert.ok(Math.abs(r.height_ft - 22.607) < 0.01, `h ~22.6 ft, got ${r.height_ft}`);
  assert.ok(near(r.volume_ft3, v), "frustum volume");
  assert.ok(Math.abs(r.volume_ft3 - 49715) < 2, `V ~49,715 ft^3, got ${r.volume_ft3}`);
  assert.ok(near(r.volume_cy, v / 27), "cy = ft^3 / 27");
  assert.ok(near(r.tons, v * 100 / 2000), "tons = V * density / 2000");
});

test("A top diameter of 0 collapses to the sharp cone (1/3) pi Rb^2 h", () => {
  const r = computeFlatTopStockpileVolume({ base_diameter_ft: 80, top_diameter_ft: 0, repose_angle_deg: 37, density_pcf: 100 });
  const Rb = 40;
  const h = Rb * tan(37); // Rt = 0
  const cone = (1 / 3) * Math.PI * Rb * Rb * h;
  assert.ok(near(r.height_ft, h), "cone height = Rb tan(repose)");
  assert.ok(near(r.volume_ft3, cone), "frustum with Rt=0 equals the sharp cone");
});

test("The height follows the repose angle through the tangent", () => {
  const steep = computeFlatTopStockpileVolume({ base_diameter_ft: 80, top_diameter_ft: 20, repose_angle_deg: 45, density_pcf: 100 });
  assert.ok(near(steep.height_ft, 30 * tan(45)), "at 45 degrees h = (Rb - Rt) * 1 = 30 ft");
  assert.ok(near(steep.height_ft, 30), "exactly 30 ft");
  const shallow = computeFlatTopStockpileVolume({ base_diameter_ft: 80, top_diameter_ft: 20, repose_angle_deg: 30, density_pcf: 100 });
  assert.ok(shallow.height_ft < steep.height_ft, "a shallower repose gives a lower pile");
  assert.ok(shallow.volume_ft3 < steep.volume_ft3, "and less volume");
});

test("Tonnage scales with bulk density", () => {
  const base = computeFlatTopStockpileVolume({ base_diameter_ft: 80, top_diameter_ft: 20, repose_angle_deg: 37, density_pcf: 100 });
  const heavy = computeFlatTopStockpileVolume({ base_diameter_ft: 80, top_diameter_ft: 20, repose_angle_deg: 37, density_pcf: 120 });
  assert.ok(near(heavy.tons, base.tons * 120 / 100), "double-check: tons linear in density");
  assert.ok(near(heavy.volume_ft3, base.volume_ft3), "density does not change the volume");
});

test("A top at least as wide as the base, and bad angles, are refused", () => {
  assert.ok(computeFlatTopStockpileVolume({ base_diameter_ft: 80, top_diameter_ft: 80, repose_angle_deg: 37, density_pcf: 100 }).error, "top = base refused");
  assert.ok(computeFlatTopStockpileVolume({ base_diameter_ft: 80, top_diameter_ft: 90, repose_angle_deg: 37, density_pcf: 100 }).error, "top > base refused");
  assert.ok(computeFlatTopStockpileVolume({ base_diameter_ft: 80, top_diameter_ft: 20, repose_angle_deg: 90, density_pcf: 100 }).error, "90 degree repose refused");
  assert.ok(computeFlatTopStockpileVolume({ base_diameter_ft: 0, top_diameter_ft: 0, repose_angle_deg: 37, density_pcf: 100 }).error, "zero base refused");
  assert.ok(computeFlatTopStockpileVolume({ base_diameter_ft: 80, top_diameter_ft: 20, repose_angle_deg: 37, density_pcf: 0 }).error, "zero density refused");
});
