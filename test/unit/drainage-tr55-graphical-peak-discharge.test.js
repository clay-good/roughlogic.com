// TR-55 graphical peak discharge: value-pin (calc-drainage.js).
//
// computeTr55GraphicalPeakDischarge: S = 1000/CN - 10, Ia = 0.2 S, Q = (P-Ia)^2/(P-Ia+S); qp = qu Am Q Fp
//   with Fp = 1.0 at 0% pond. Only the generic sweeps drove it. The independently computable pieces (Q,
//   Ia/P, the assembly identity) are authored from TR-55 Chapter 4, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTr55GraphicalPeakDischarge as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("TR-55 example 4-1 (0.39 mi^2, CN 75, 6 in type II, Tc 1.53 hr)", () => {
  const CN = 75, P = 6, Am = 0.39;
  const S = 1000 / CN - 10, Ia = 0.2 * S;
  const r = compute({ tc_hr: 1.53, curve_number: CN, rainfall_in: P, area_mi2: Am, rainfall_type: "II", pond_pct: 0 });
  assert.ok(near(r.retention_s_in, S), "S = 1000/CN - 10");
  assert.ok(near(r.runoff_in, Math.pow(P - Ia, 2) / (P - Ia + S)), "Q ~ 3.28 in");
  assert.ok(near(r.ia_over_p, Ia / P), "Ia/P ~ 0.111");
  assert.ok(near(r.fp, 1), "Fp = 1.0 at 0% pond");
  assert.ok(near(r.qp_cfs, r.qu_csm_in * Am * r.runoff_in * r.fp), "qp = qu Am Q Fp");
  assert.ok(Math.abs(r.qp_cfs - 344) < 2, "example 4-1 peak ~ 344 cfs");
});

test("Guards: CN at or below 40, non-positive Tc/area", () => {
  assert.ok(compute({ tc_hr: 1.5, curve_number: 40, rainfall_in: 6, area_mi2: 0.39 }).error, "CN 40 refused");
  assert.ok(compute({ tc_hr: 0, curve_number: 75, rainfall_in: 6, area_mi2: 0.39 }).error, "zero Tc");
  assert.ok(compute({ tc_hr: 1.5, curve_number: 75, rainfall_in: 6, area_mi2: 0 }).error, "zero area");
});
