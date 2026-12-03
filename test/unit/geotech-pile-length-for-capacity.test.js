// Pile embedment for a target capacity (alpha method inverse): value-pin (calc-geotech.js).
//
// computePileLengthForCapacity: the ultimate demand is Qall x FS; the tip Qp = 9 cu (pi D^2/4) is fixed
//   by the diameter, so the skin friction must supply the rest and L = (Qall FS - Qp)/(alpha cu pi D).
//   Only the generic sweeps drove it. The inverse of the alpha method is authored here (FHWA / Das) and
//   checked against the forward capacity, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePileLengthForCapacity as compute, computePileAxialCapacity as forward } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Qall 50 kip, D 1.3333 ft, cu 1 ksf, alpha 0.55, FS 3 -> Qult 150, Qp 12.6, L 59.7 ft", () => {
  const r = compute({ qall_target_kip: 50, d_ft: 1.3333, cu_ksf: 1, alpha: 0.55, fs: 3 });
  const ap = Math.PI * 1.3333 * 1.3333 / 4;
  assert.ok(near(r.qult_kip, 50 * 3), "Qall x FS = 150");
  assert.ok(near(r.qp_kip, 9 * 1 * ap), "9 cu (pi D^2/4)");
  assert.ok(near(r.qs_required_kip, 150 - r.qp_kip), "Qult - Qp");
  assert.ok(near(r.l_ft, r.qs_required_kip / (0.55 * 1 * Math.PI * 1.3333)), "(Qult - Qp)/(alpha cu pi D)");
  assert.ok(near(r.l_ft, 59.656, 1e-2), "~59.7 ft");
});

test("The length round-trips: a pile of that length carries the target Qall", () => {
  const r = compute({ qall_target_kip: 50, d_ft: 1.3333, cu_ksf: 1, alpha: 0.55, fs: 3 });
  const back = forward({ d_ft: 1.3333, l_ft: r.l_ft, cu_ksf: 1, alpha: 0.55, fs: 3 });
  assert.ok(near(back.qall_kip, 50, 1e-6), "forward capacity matches the target");
});

test("Guards: end bearing alone already meets the target; non-positive target/diameter", () => {
  assert.ok(compute({ qall_target_kip: 1, d_ft: 5, cu_ksf: 5, alpha: 0.55, fs: 3 }).error, "tip alone meets ultimate -> refused");
  assert.ok(compute({ qall_target_kip: 0, d_ft: 1.3333, cu_ksf: 1 }).error, "zero target refused");
  assert.ok(compute({ qall_target_kip: 50, d_ft: 0, cu_ksf: 1 }).error, "zero diameter refused");
});
