// TR-55 detention-storage sizing: value-pin (calc-drainage.js).
//
// computeTr55DetentionStorage: Vr = 53.33 Q Am (acre-ft), ratio = qo/qi, Vs/Vr from the figure 6-1 cubic,
//   Vs = max(0, Vs/Vr) * Vr. Only the generic sweeps drove it. The independently computable pieces (ratio,
//   Vr, the assembly identity) are authored from TR-55 Chapter 6, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTr55DetentionStorage as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("TR-55 example 6-1 (qi 360, qo 180, Q 3.4 in, 0.117 mi^2)", () => {
  const Q = 3.4, Am = 0.117;
  const r = compute({ qi_cfs: 360, qo_cfs: 180, runoff_in: Q, area_mi2: Am, rainfall_type: "II" });
  assert.ok(near(r.qo_qi, 0.5), "qo/qi = 0.5");
  assert.ok(near(r.vr_acreft, 53.33 * Q * Am), "Vr = 53.33 Q Am ~ 21.2 acre-ft");
  assert.ok(near(r.vs_acreft, Math.max(0, r.vs_vr) * r.vr_acreft), "Vs = (Vs/Vr) Vr");
  assert.ok(Math.abs(r.vs_acreft - 5.9) < 0.2, "example 6-1 storage ~ 5.9 acre-ft");
});

test("Out of the 0.1-0.8 ratio range is flagged", () => {
  const r = compute({ qi_cfs: 360, qo_cfs: 320, runoff_in: 3.4, area_mi2: 0.117, rainfall_type: "II" });
  assert.equal(r.out_of_range, true, "qo/qi ~ 0.89 > 0.8");
});

test("Guards: outflow >= inflow, bad rainfall type", () => {
  assert.ok(compute({ qi_cfs: 180, qo_cfs: 360, runoff_in: 3.4, area_mi2: 0.117 }).error, "qo >= qi refused");
  assert.ok(compute({ qi_cfs: 360, qo_cfs: 180, runoff_in: 3.4, area_mi2: 0.117, rainfall_type: "Z" }).error, "bad type");
});
