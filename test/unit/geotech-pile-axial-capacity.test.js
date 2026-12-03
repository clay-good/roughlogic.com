// Alpha-method single-pile axial capacity in clay: value-pin (calc-geotech.js).
//
// computePileAxialCapacity: Qult = alpha cu (pi D L) + 9 cu (pi D^2/4) -- skin friction plus end bearing
//   with Skempton's Nc = 9; allowable Qall = Qult/FS. Only the generic sweeps drove it. The total-stress
//   alpha method is authored here (FHWA / Das), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePileAxialCapacity as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("D 1.3333 ft, L 40 ft, cu 1 ksf, alpha 0.55, FS 3 -> Qs 92.2, Qp 12.6, Qult 104.7, Qall 34.9 kip", () => {
  const r = compute({ d_ft: 1.3333, l_ft: 40, cu_ksf: 1, alpha: 0.55, fs: 3 });
  const as = Math.PI * 1.3333 * 40, ap = Math.PI * 1.3333 * 1.3333 / 4;
  assert.ok(near(r.qs_kip, 0.55 * 1 * as), "alpha cu (pi D L)");
  assert.ok(near(r.qp_kip, 9 * 1 * ap), "9 cu (pi D^2/4)");
  assert.ok(near(r.qult_kip, r.qs_kip + r.qp_kip), "skin + tip");
  assert.ok(near(r.qall_kip, r.qult_kip / 3), "Qult / FS");
  assert.ok(near(r.skin_frac, r.qs_kip / r.qult_kip), "skin share");
  assert.ok(r.skin_frac > 0.85, "skin friction dominates a long slender pile");
});

test("Guards: tip shallower than 4 diameters, alpha over 1, FS below 1", () => {
  assert.ok(compute({ d_ft: 2, l_ft: 5, cu_ksf: 1, alpha: 0.55, fs: 3 }).error, "L < 4D refused (Nc=9 invalid)");
  assert.ok(compute({ d_ft: 1, l_ft: 40, cu_ksf: 1, alpha: 1.5, fs: 3 }).error, "alpha > 1 refused");
  assert.ok(compute({ d_ft: 1, l_ft: 40, cu_ksf: 1, alpha: 0.55, fs: 0.5 }).error, "FS < 1 refused");
});

test("Guards: non-positive diameter, length, shear strength", () => {
  assert.ok(compute({ d_ft: 0, l_ft: 40, cu_ksf: 1 }).error, "zero diameter refused");
  assert.ok(compute({ d_ft: 1, l_ft: 0, cu_ksf: 1 }).error, "zero length refused");
  assert.ok(compute({ d_ft: 1, l_ft: 40, cu_ksf: 0 }).error, "zero cu refused");
});
