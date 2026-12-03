// Stefan / modified-Berggren frost penetration: value-pin (calc-geotech.js).
//
// computeFrostDepthBerggren: Stefan X = sqrt(48 kf FI / L) with the volumetric latent heat L = 144 x dry
//   density x water content/100 (144 BTU/lb heat of fusion, 48 = 2 x 24 for F-days -> F-hours); the
//   modified-Berggren depth = lambda x Stefan. Only the generic sweeps drove it. The heat-of-fusion frost
//   model is authored here (US Army Corps / FHWA), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFrostDepthBerggren as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("FI 2000, kf 1.0, 100 pcf, 15% water, lambda 0.8 -> L 2160, Stefan 6.67 ft, Berggren 5.33 ft", () => {
  const r = compute({ freezing_index_f_days: 2000, frozen_conductivity_btu: 1.0, dry_density_pcf: 100, water_content_pct: 15, berggren_lambda: 0.8 });
  assert.ok(near(r.volumetric_latent_heat_btu_ft3, 144 * 100 * (15 / 100)), "144 gamma_d w/100 = 2160");
  assert.ok(near(r.stefan_depth_ft, Math.sqrt(48 * 1.0 * 2000 / 2160)), "sqrt(48 kf FI / L)");
  assert.ok(near(r.stefan_depth_ft, 6.66667, 1e-4), "~6.67 ft");
  assert.ok(near(r.berggren_depth_ft, 0.8 * r.stefan_depth_ft), "lambda x Stefan");
  assert.ok(near(r.berggren_depth_ft, 5.33333, 1e-4), "~5.33 ft");
});

test("A drier soil freezes deeper (less latent heat to overcome)", () => {
  const wet = compute({ freezing_index_f_days: 2000, frozen_conductivity_btu: 1.0, dry_density_pcf: 100, water_content_pct: 15, berggren_lambda: 0.8 });
  const dry = compute({ freezing_index_f_days: 2000, frozen_conductivity_btu: 1.0, dry_density_pcf: 100, water_content_pct: 8, berggren_lambda: 0.8 });
  assert.ok(dry.stefan_depth_ft > wet.stefan_depth_ft, "less moisture -> deeper frost");
});

test("Guards: non-positive freezing index/conductivity/density, water content under 1 percent", () => {
  assert.ok(compute({ freezing_index_f_days: 0, frozen_conductivity_btu: 1, dry_density_pcf: 100, water_content_pct: 15 }).error, "zero FI refused");
  assert.ok(compute({ freezing_index_f_days: 2000, frozen_conductivity_btu: 0, dry_density_pcf: 100, water_content_pct: 15 }).error, "zero conductivity refused");
  assert.ok(compute({ freezing_index_f_days: 2000, frozen_conductivity_btu: 1, dry_density_pcf: 100, water_content_pct: 0.15 }).error, "water content as a fraction refused");
});
