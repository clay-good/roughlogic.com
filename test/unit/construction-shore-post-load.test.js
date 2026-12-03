// ACI 347 formwork shore post load: value-pin (calc-construction.js).
//
// computeShorePostLoad gives the slab dead load (slab_in/12 * unit_weight), the
// ACI 347 combined design pressure max(slab + form + live, 100 psf floor), the
// tributary area (spacing_x * spacing_y), the per-shore load, and the shore
// utilization. Only the generic sweeps drove it. The in->ft conversion and the
// 100 psf ACI 347 minimum are authored here from the guide, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShorePostLoad } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8 in slab at 150 pcf on 4x4 shores matches the ACI 347 recompute", () => {
  const r = computeShorePostLoad({ slab_in: 8, unit_weight: 150, form_load: 10, live_load: 50, spacing_x: 4, spacing_y: 4, shore_capacity: 6000, min_design_psf: 100 });
  assert.ok(near(r.slab_load, (8 / 12) * 150), "slab load = (in/12)*pcf");
  assert.ok(near(r.slab_load, 100), "8 in of 150 pcf concrete = 100 psf");
  assert.ok(near(r.design_psf, 100 + 10 + 50), "design = slab + form + live");
  assert.ok(near(r.design_psf, 160), "design = 160 psf (above the 100 floor)");
  assert.ok(near(r.trib_area, 16), "tributary = 4*4 = 16 sq ft");
  assert.ok(near(r.shore_load, 160 * 16), "per-shore load = design * tributary");
  assert.ok(near(r.shore_load, 2560), "2560 lb");
  assert.ok(near(r.utilization, 2560 / 6000), "utilization = load / capacity");
  assert.ok(near(r.utilization, 0.4266666666666667), "0.427");
});

test("The ACI 347 100 psf floor governs a thin pour", () => {
  // 2 in slab: 25 + 10 + 50 = 85 psf, below the 100 psf minimum.
  const r = computeShorePostLoad({ slab_in: 2, unit_weight: 150, form_load: 10, live_load: 50, spacing_x: 4, spacing_y: 4, shore_capacity: 6000, min_design_psf: 100 });
  assert.ok(near(r.slab_load, (2 / 12) * 150), "slab load = 25 psf");
  assert.ok(near(r.slab_load, 25), "25 psf");
  assert.ok(near(r.design_psf, 100), "floored at the 100 psf ACI minimum, not 85");
});

test("The buggy case: a 125 psf floor lifts a light pour", () => {
  // Same thin pour, but the user raises the minimum to 125 psf for motorized buggies.
  const r = computeShorePostLoad({ slab_in: 2, unit_weight: 150, form_load: 10, live_load: 75, spacing_x: 4, spacing_y: 4, shore_capacity: 6000, min_design_psf: 125 });
  // 25 + 10 + 75 = 110 < 125, so the floor governs.
  assert.ok(near(r.design_psf, 125), "the 125 psf buggy floor governs");
});

test("Per-shore load scales with tributary area", () => {
  const tight = computeShorePostLoad({ slab_in: 8, unit_weight: 150, form_load: 10, live_load: 50, spacing_x: 3, spacing_y: 3, shore_capacity: 6000 });
  const wide = computeShorePostLoad({ slab_in: 8, unit_weight: 150, form_load: 10, live_load: 50, spacing_x: 6, spacing_y: 6, shore_capacity: 6000 });
  assert.ok(near(wide.shore_load / tight.shore_load, (6 * 6) / (3 * 3)), "quadrupling the grid area quadruples the load");
  assert.ok(near(tight.trib_area, 9), "3x3 = 9 sq ft");
});

test("Unit weight drives the slab dead load linearly", () => {
  const normal = computeShorePostLoad({ slab_in: 10, unit_weight: 150, form_load: 0, live_load: 0, spacing_x: 4, spacing_y: 4, shore_capacity: 6000, min_design_psf: 0 });
  const light = computeShorePostLoad({ slab_in: 10, unit_weight: 115, form_load: 0, live_load: 0, spacing_x: 4, spacing_y: 4, shore_capacity: 6000, min_design_psf: 0 });
  assert.ok(near(normal.slab_load / light.slab_load, 150 / 115), "slab load tracks the unit weight");
  assert.ok(near(normal.slab_load, (10 / 12) * 150), "10 in at 150 pcf = 125 psf");
  assert.ok(near(normal.slab_load, 125), "125 psf");
});

test("Non-positive geometry and negative loads are refused", () => {
  assert.ok(computeShorePostLoad({ slab_in: 0, spacing_x: 4, spacing_y: 4, shore_capacity: 6000 }).error, "zero slab refused");
  assert.ok(computeShorePostLoad({ slab_in: 8, spacing_x: 0, spacing_y: 4, shore_capacity: 6000 }).error, "zero spacing refused");
  assert.ok(computeShorePostLoad({ slab_in: 8, spacing_x: 4, spacing_y: 4, shore_capacity: 0 }).error, "zero capacity refused");
  assert.ok(computeShorePostLoad({ slab_in: 8, spacing_x: 4, spacing_y: 4, shore_capacity: 6000, live_load: -1 }).error, "negative load refused");
});
