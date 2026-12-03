// Horizontal (bunker/trench) silo forage capacity: value-pin (calc-agriculture.js).
//
// computeBunkerSiloCapacity: trapezoidal cross-section A = (bottom + top)/2 x average depth, volume =
//   A x length, tons = volume x as-fed density / 2000 (NRCS / MWPS forage-storage sizing). Only the
//   generic sweeps drove it. The geometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBunkerSiloCapacity as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30x30 ft, 8 ft deep, 100 ft long, 44 lb/ft^3 -> 240 ft^2, 24000 ft^3, 528 tons", () => {
  const r = compute({ bottom_width_ft: 30, top_width_ft: 30, average_depth_ft: 8, length_ft: 100, density_lb_ft3: 44 });
  assert.ok(near(r.cross_section_ft2, ((30 + 30) / 2) * 8), "trapezoid cross-section = 240 ft^2");
  assert.ok(near(r.volume_ft3, 240 * 100), "24000 ft^3");
  assert.ok(near(r.volume_yd3, 24000 / 27), "888.89 yd^3");
  assert.ok(near(r.tons, 24000 * 44 / 2000), "528 tons as fed");
  assert.ok(near(r.tons, 528), "528 tons");
});

test("Sloped walls (wider top) average the two widths", () => {
  const r = compute({ bottom_width_ft: 20, top_width_ft: 40, average_depth_ft: 8, length_ft: 100, density_lb_ft3: 44 });
  assert.ok(near(r.cross_section_ft2, ((20 + 40) / 2) * 8), "same mean width -> same 240 ft^2");
  assert.ok(near(r.tons, 528), "same capacity as the vertical-walled 30/30 case");
});

test("Guards: every dimension and the density must be positive", () => {
  assert.ok(compute({ bottom_width_ft: 0, top_width_ft: 30, average_depth_ft: 8, length_ft: 100 }).error, "zero bottom refused");
  assert.ok(compute({ bottom_width_ft: 30, top_width_ft: 0, average_depth_ft: 8, length_ft: 100 }).error, "zero top refused");
  assert.ok(compute({ bottom_width_ft: 30, top_width_ft: 30, average_depth_ft: 0, length_ft: 100 }).error, "zero depth refused");
  assert.ok(compute({ bottom_width_ft: 30, top_width_ft: 30, average_depth_ft: 8, length_ft: 0 }).error, "zero length refused");
  assert.ok(compute({ bottom_width_ft: 30, top_width_ft: 30, average_depth_ft: 8, length_ft: 100, density_lb_ft3: 0 }).error, "zero density refused");
});
