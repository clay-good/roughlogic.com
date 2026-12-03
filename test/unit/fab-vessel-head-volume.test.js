// Dished pressure-vessel head volume: value-pin (calc-fab.js).
//
// computeVesselHeadVolume: 2:1 semi-elliptical head = pi D^3 / 24; hemispherical = pi D^3 / 12; ASME
//   flanged-and-dished ~ 0.0810 D^3; straight flange = pi/4 D^2 x length; gallons = in^3 / 231; dish
//   depth D/4 (elliptical), D/2 (hemi), 0.169 D (F&D). Only the generic sweeps drove it. The geometry
//   is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVesselHeadVolume as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("48 in 2:1 elliptical head, no flange -> pi D^3/24 = 14476 in3, 62.67 gal, 12 in dish", () => {
  const r = compute({ inside_diameter_in: 48, head_type: "elliptical", straight_flange_in: 0 });
  assert.ok(near(r.head_volume_in3, Math.PI / 24 * 48 ** 3), "pi D^3 / 24");
  assert.ok(near(r.head_volume_gal, (Math.PI / 24 * 48 ** 3) / 231), "/ 231 = 62.67 gal");
  assert.ok(near(r.total_volume_gal, r.head_volume_gal), "no straight flange");
  assert.ok(near(r.head_depth_in, 48 / 4), "elliptical dish depth D/4 = 12 in");
});

test("Hemispherical is twice the elliptical bulge; a straight flange adds a cylinder", () => {
  const hemi = compute({ inside_diameter_in: 48, head_type: "hemispherical" });
  assert.ok(near(hemi.head_volume_in3, Math.PI / 12 * 48 ** 3), "pi D^3/12");
  assert.ok(near(hemi.head_depth_in, 48 / 2), "hemi dish depth D/2 = 24 in");
  const flanged = compute({ inside_diameter_in: 48, head_type: "elliptical", straight_flange_in: 6 });
  assert.ok(near(flanged.total_volume_gal, (Math.PI / 24 * 48 ** 3 + Math.PI / 4 * 48 * 48 * 6) / 231), "head + pi/4 D^2 x 6");
});

test("Guards: non-positive diameter, negative flange, unknown head type", () => {
  assert.ok(compute({ inside_diameter_in: 0 }).error, "zero diameter refused");
  assert.ok(compute({ inside_diameter_in: 48, straight_flange_in: -1 }).error, "negative flange refused");
  assert.ok(compute({ inside_diameter_in: 48, head_type: "conical" }).error, "unknown head type refused");
});
