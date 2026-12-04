// Conduit jam ratio (Southwire / IEEE 1185): value-pin (calc-electricalanalysis.js).
//
// computeConduitJamRatio: jam ratio = 1.05 * conduit ID / conductor OD (1.05 for bend ovality); exactly
//   three same-size conductors jam when the ratio is 2.8-3.2. Only the generic sweeps drove it. Values
//   authored from the Southwire/IEEE jam rule, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConduitJamRatio as compute } from "../../calc-electricalanalysis.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.067 in ID, 0.65 in OD, 3 conductors", () => {
  const r = compute({ conduit_id_in: 2.067, conductor_od_in: 0.65, n_conductors: 3 });
  assert.ok(near(r.ratio, 1.05 * 2.067 / 0.65), "1.05 * ID/OD = 3.34");
  assert.ok(near(r.ratio_straight, 2.067 / 0.65), "straight ID/OD for contrast");
  assert.equal(r.in_band, false, "3.34 is outside the 2.8-3.2 band");
  assert.equal(r.jam_prone, false);
});

test("Three conductors in the 2.8-3.2 band are jam-prone; two are not", () => {
  const jam = compute({ conduit_id_in: 1.9, conductor_od_in: 0.65, n_conductors: 3 });
  assert.ok(jam.ratio >= 2.8 && jam.ratio <= 3.2, "ratio lands in the band");
  assert.equal(jam.jam_prone, true);
  const two = compute({ conduit_id_in: 1.9, conductor_od_in: 0.65, n_conductors: 2 });
  assert.equal(two.jam_prone, false, "only exactly three triangulate");
});

test("Guards: OD not smaller than ID, conductors do not fit", () => {
  assert.ok(compute({ conduit_id_in: 1, conductor_od_in: 1.2, n_conductors: 3 }).error, "OD >= ID");
  assert.ok(compute({ conduit_id_in: 1.1, conductor_od_in: 1.0, n_conductors: 3 }).error, "3 do not fit");
});
