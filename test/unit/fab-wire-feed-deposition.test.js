// Wire-feed melt-off and deposition rate: value-pin (calc-fab.js).
//
// computeWireFeedDeposition: wire area = pi/4 d^2; melt-off lb/hr = WFS(in/min) x 60 x area x 0.2836
//   (steel density); deposition lb/hr = melt-off x efficiency. Only the generic sweeps drove it. The
//   geometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWireFeedDeposition as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.035 in wire at 300 in/min, 92% eff -> 4.911 lb/hr melt, 4.518 lb/hr deposit", () => {
  const r = compute({ wfs_in_min: 300, wire_dia_in: 0.035, deposition_eff: 0.92 });
  assert.ok(near(r.wire_area_in2, (Math.PI / 4) * 0.035 * 0.035), "pi/4 d^2 cross-section");
  assert.ok(near(r.melt_lb_hr, 300 * 60 * r.wire_area_in2 * 0.2836), "WFS x 60 x area x density = 4.911");
  assert.ok(near(r.deposit_lb_hr, r.melt_lb_hr * 0.92), "melt x eff = 4.518 lb/hr");
});

test("Melt-off scales with the square of the wire diameter", () => {
  const thin = compute({ wfs_in_min: 300, wire_dia_in: 0.035, deposition_eff: 0.92 });
  const thick = compute({ wfs_in_min: 300, wire_dia_in: 0.070, deposition_eff: 0.92 });
  assert.ok(near(thick.melt_lb_hr, 4 * thin.melt_lb_hr), "double the diameter, 4x the melt-off");
});

test("Guards: non-positive WFS and diameter, efficiency out of (0,1]", () => {
  assert.ok(compute({ wfs_in_min: 0, wire_dia_in: 0.035 }).error, "zero WFS refused");
  assert.ok(compute({ wfs_in_min: 300, wire_dia_in: 0 }).error, "zero diameter refused");
  assert.ok(compute({ wfs_in_min: 300, wire_dia_in: 0.035, deposition_eff: 1.5 }).error, "eff > 1 refused");
});
