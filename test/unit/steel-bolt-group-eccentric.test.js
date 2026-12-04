// Eccentrically loaded bolt group, elastic (vector) method: value-pin (calc-steel.js).
//
// computeBoltGroupEccentric: the elastic method superposes the direct shear P/n on every bolt with the
//   torsional shear M r / Ip from the moment M = P e, Ip = Ix + Iy the polar moment of the bolt pattern. The
//   worst bolt (far corner) resultant = sqrt(tors_h^2 + (direct + tors_v)^2). Only the generic sweeps drove
//   it. The method is authored here from mechanics, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoltGroupEccentric as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50 kip at 6 in on a 2x3 group (3 in gage, 3 in pitch) -> Ip 49.5, 25.18 kip corner resultant", () => {
  const r = compute({ load_kip: 50, ecc_in: 6, ncols: 2, nrows: 3, gage_in: 3, pitch_in: 3 });
  assert.equal(r.n, 6, "2 x 3 = 6 bolts");
  assert.ok(near(r.moment, 50 * 6), "M = P e = 300 kip-in");
  assert.ok(near(r.ix, 2 * 3 * 3 * (3 ** 3 - 3) / 12), "sum y^2 = 36 in^2");
  assert.ok(near(r.iy, 3 * 3 * 3 * (2 ** 3 - 2) / 12), "sum x^2 = 13.5 in^2");
  assert.ok(near(r.ip, 49.5), "Ip = Ix + Iy");
  assert.ok(near(r.direct_kip, 50 / 6), "P/n = 8.333 kip");
  assert.ok(near(r.tors_h, 300 * 3 / 49.5), "M ymax / Ip");
  assert.ok(near(r.tors_v, 300 * 1.5 / 49.5), "M xmax / Ip");
  assert.ok(near(r.resultant_kip, Math.hypot(300 * 3 / 49.5, 50 / 6 + 300 * 1.5 / 49.5)), "corner resultant");
  assert.ok(near(r.resultant_kip, 25.183, 0.001), "pinned decimal");
});

test("Zero eccentricity is pure direct shear P/n on every bolt", () => {
  const r = compute({ load_kip: 60, ecc_in: 0, ncols: 2, nrows: 3, gage_in: 3, pitch_in: 3 });
  assert.ok(near(r.resultant_kip, 60 / 6), "10 kip each, no torsion");
});

test("Guards: fractional bolt count, non-positive load/gage", () => {
  assert.ok(compute({ load_kip: 50, ecc_in: 6, ncols: 2.5, nrows: 3 }).error, "fractional columns refused");
  assert.ok(compute({ load_kip: 0, ecc_in: 6, ncols: 2, nrows: 3 }).error, "zero load refused");
  assert.ok(compute({ load_kip: 50, ecc_in: 6, ncols: 2, nrows: 3, gage_in: 0 }).error, "zero gage refused");
});
