// Condensate return line sizing (sized for flash steam): value-pin (calc-pipefit.js).
//
// computeCondensateReturnSizing: flash = load * flash fraction; volumetric flow = flash * specific volume
//   / 60; required area = flow / velocity ceiling. Only the generic sweeps drove it. Values authored from
//   the continuity relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCondensateReturnSizing as compute } from "../../calc-pipefit.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("800 lb/hr, 13% flash, 26.8 ft3/lb, 4000 ft/min", () => {
  const r = compute({ condensate_lbhr: 800, flash_fraction: 0.13, spec_vol_ft3lb: 26.8, vel_ceiling_fpm: 4000 });
  const flash = 800 * 0.13;
  const cfm = flash * 26.8 / 60;
  const areaFt2 = cfm / 4000;
  assert.ok(near(r.flash_lbhr, flash), "104 lb/hr of flash");
  assert.ok(near(r.vol_cfm, cfm), "46.5 cfm");
  assert.ok(near(r.req_area_in2, areaFt2 * 144), "required area 1.67 in^2");
  assert.ok(near(r.req_dia_in, Math.sqrt(4 * areaFt2 / Math.PI) * 12), "1.46 in diameter");
});

test("Guards: flash fraction at/over 1, non-positive load", () => {
  assert.ok(compute({ condensate_lbhr: 800, flash_fraction: 1, spec_vol_ft3lb: 26.8, vel_ceiling_fpm: 4000 }).error, "flash must be < 1");
  assert.ok(compute({ condensate_lbhr: 0, flash_fraction: 0.13, spec_vol_ft3lb: 26.8, vel_ceiling_fpm: 4000 }).error, "zero load");
});
