// Compaction-roller production (area and volume rate): value-pin (calc-earthwork.js).
//
// computeCompactionRollerProduction: compacted area/hr = width x speed x 5280 x efficiency / passes
//   (speed in mph -> ft/hr via 5280); area/hr in SY = /9; volume/hr in CCY = area_sf x (lift/12) / 27.
//   The surface rate is independent of lift; only the volume rate scales with it. Only the generic
//   sweeps drove it. The mph->ft and the pass division are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCompactionRollerProduction } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("7 ft drum, 3 mph, 8 in lift, 4 passes, 0.75 eff -> 20,790 sf/hr, 2310 sy/hr, ~513 ccy/hr", () => {
  const r = computeCompactionRollerProduction({ drum_width_ft: 7, speed_mph: 3, lift_in: 8, passes: 4, efficiency: 0.75 });
  assert.ok(near(r.area_sf_hr, 7 * 3 * 5280 * 0.75 / 4), "area = width x speed x 5280 x eff / passes");
  assert.equal(r.area_sf_hr, 20790);
  assert.ok(near(r.area_sy_hr, 20790 / 9), "SY = SF / 9");
  assert.equal(r.area_sy_hr, 2310);
  assert.ok(near(r.production_ccy_hr, 20790 * (8 / 12) / 27), "CCY = area_sf x (lift/12) / 27");
});

test("The surface rate is independent of lift; the volume rate scales with it", () => {
  const thin = computeCompactionRollerProduction({ drum_width_ft: 7, speed_mph: 3, lift_in: 6, passes: 4 });
  const thick = computeCompactionRollerProduction({ drum_width_ft: 7, speed_mph: 3, lift_in: 12, passes: 4 });
  assert.equal(thin.area_sf_hr, thick.area_sf_hr, "same area rate regardless of lift");
  assert.ok(near(thick.production_ccy_hr, thin.production_ccy_hr * 2), "double the lift, double the volume rate");
});

test("More passes lower the production proportionally", () => {
  const two = computeCompactionRollerProduction({ drum_width_ft: 7, speed_mph: 3, lift_in: 8, passes: 2 });
  const four = computeCompactionRollerProduction({ drum_width_ft: 7, speed_mph: 3, lift_in: 8, passes: 4 });
  assert.ok(near(four.area_sf_hr, two.area_sf_hr / 2), "twice the passes, half the area rate");
});

test("Guards: non-positive width/speed/lift/passes/eff, efficiency over 1, non-integer passes", () => {
  assert.ok(computeCompactionRollerProduction({ drum_width_ft: 0, speed_mph: 3, lift_in: 8, passes: 4 }).error, "zero width refused");
  assert.ok(computeCompactionRollerProduction({ drum_width_ft: 7, speed_mph: 3, lift_in: 8, passes: 4, efficiency: 75 }).error, "efficiency as percent refused");
  assert.ok(computeCompactionRollerProduction({ drum_width_ft: 7, speed_mph: 3, lift_in: 8, passes: 3.5 }).error, "non-integer passes refused");
});
