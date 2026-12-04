// Combined tension-shear for a bearing bolt (AISC 360-22 J3.8): value-pin (calc-steel.js).
//
// computeSteelBoltTensionShear: F'nt = 1.3 Fnt - (Fnt/(phi Fnv)) frv <= Fnt (LRFD, phi 0.75), floored at 0;
//   available tension = phi F'nt Ab. Only the generic sweeps drove it. The interaction is authored here from
//   AISC, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelBoltTensionShear as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("A325-N Fnt 90, Fnv 54, Ab 0.601, frv 20 ksi, LRFD -> F'nt 72.56 ksi, 32.70 kip available", () => {
  const r = compute({ fnt_ksi: 90, fnv_ksi: 54, ab_in2: 0.601, frv_ksi: 20, method: "LRFD" });
  const k = 90 / (0.75 * 54);
  assert.ok(near(r.fpnt_ksi, Math.min(1.3 * 90 - k * 20, 90)), "1.3 Fnt - (Fnt/(phi Fnv)) frv");
  assert.ok(near(r.avail_tension_kip, 0.75 * Math.min(1.3 * 90 - k * 20, 90) * 0.601), "phi F'nt Ab = 32.70 kip");
  assert.ok(near(r.pure_tension_kip, 0.75 * 90 * 0.601), "no-shear tension = 40.57 kip");
});

test("F'nt is capped at Fnt when shear is absent (no 1.3 benefit)", () => {
  const r = compute({ fnt_ksi: 90, fnv_ksi: 54, ab_in2: 0.601, frv_ksi: 0, method: "LRFD" });
  assert.ok(near(r.fpnt_ksi, 90), "capped at Fnt, not 1.3 Fnt");
});

test("Required shear above the bolt's available shear stress is refused (bolt fails in shear)", () => {
  assert.ok(compute({ fnt_ksi: 90, fnv_ksi: 54, ab_in2: 0.601, frv_ksi: 45, method: "LRFD" }).error, "45 > 0.75 x 54 = 40.5 ksi");
});

test("Guards: non-positive Fnt/Fnv/Ab", () => {
  assert.ok(compute({ fnt_ksi: 0, fnv_ksi: 54, ab_in2: 0.601 }).error, "zero Fnt refused");
  assert.ok(compute({ fnt_ksi: 90, fnv_ksi: 54, ab_in2: 0 }).error, "zero Ab refused");
});
