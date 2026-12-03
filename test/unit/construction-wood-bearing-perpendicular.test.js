// NDS 3.10 bearing perpendicular to grain: value-pin (calc-construction.js).
//
// computeWoodBearingPerpendicular gives fc_perp = R/(b*lb) against
// Fc_perp' = Fc_perp*Cb, with the 3.10.4 bearing-area factor
// Cb = (lb + 0.375)/lb for a bearing under 6 in and not within 3 in of the
// member end (1.0 otherwise), plus the required length R/(b*Fc_perp) at Cb=1.
// Only the generic sweeps drove it. The 0.375 in increase and the 6 in
// threshold are the NDS 3.10.4 values, authored here from the standard.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWoodBearingPerpendicular } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1.5 in bearing: Cb = (1.5+0.375)/1.5 = 1.25 and the stresses recompute", () => {
  const r = computeWoodBearingPerpendicular({ r_lb: 800, b_in: 1.5, lb_in: 1.5, fcperp_psi: 625, near_end: "no" });
  assert.ok(near(r.cb_f, (1.5 + 0.375) / 1.5), "Cb = (lb+0.375)/lb");
  assert.ok(near(r.cb_f, 1.25), "Cb = 1.25");
  assert.ok(near(r.fcperp_adj_psi, 625 * 1.25), "Fc_perp' = Fc_perp*Cb");
  assert.ok(near(r.fcperp_adj_psi, 781.25), "Fc_perp' = 781.25 psi");
  assert.ok(near(r.fc_perp_psi, 800 / (1.5 * 1.5)), "fc_perp = R/(b*lb)");
  assert.ok(near(r.fc_perp_psi, 355.5555555555556), "fc_perp = 355.56 psi");
  assert.ok(near(r.dcr, r.fc_perp_psi / r.fcperp_adj_psi), "DCR = fc_perp/Fc_perp'");
  assert.ok(near(r.lb_req_in, 800 / (1.5 * 625)), "required length at Cb=1");
  assert.ok(near(r.lb_req_in, 0.8533333333333334), "lb_req = 0.853 in");
});

test("The bearing-area increase is 0.375 in: a 3 in bearing gives Cb = 1.125", () => {
  const r = computeWoodBearingPerpendicular({ r_lb: 800, b_in: 1.5, lb_in: 3, fcperp_psi: 625, near_end: "no" });
  assert.ok(near(r.cb_f, (3 + 0.375) / 3), "Cb = (lb+0.375)/lb");
  assert.ok(near(r.cb_f, 1.125), "Cb = 1.125");
});

test("A 6 in or longer bearing gets no Cb bump (threshold is 6 in)", () => {
  const six = computeWoodBearingPerpendicular({ r_lb: 800, b_in: 1.5, lb_in: 6, fcperp_psi: 625, near_end: "no" });
  assert.equal(six.cb_f, 1.0, "lb = 6 in -> Cb = 1.0 (the rule is lb < 6)");
  const justUnder = computeWoodBearingPerpendicular({ r_lb: 800, b_in: 1.5, lb_in: 5.9, fcperp_psi: 625, near_end: "no" });
  assert.ok(justUnder.cb_f > 1.0, "5.9 in still qualifies");
  assert.ok(near(justUnder.cb_f, (5.9 + 0.375) / 5.9), "Cb = (5.9+0.375)/5.9");
});

test("A bearing within 3 in of the end gets no Cb bump", () => {
  const nearEnd = computeWoodBearingPerpendicular({ r_lb: 800, b_in: 1.5, lb_in: 1.5, fcperp_psi: 625, near_end: "yes" });
  assert.equal(nearEnd.cb_f, 1.0, "near the end -> Cb = 1.0");
  assert.ok(near(nearEnd.fcperp_adj_psi, 625), "Fc_perp' falls back to the bare Fc_perp");
});

test("Required length delivers exactly Fc_perp when the bearing is that long", () => {
  // At lb = lb_req the stress R/(b*lb) should equal the bare Fc_perp (the Cb=1 basis).
  const r = computeWoodBearingPerpendicular({ r_lb: 800, b_in: 1.5, lb_in: 1.5, fcperp_psi: 625, near_end: "no" });
  const atReq = computeWoodBearingPerpendicular({ r_lb: 800, b_in: 1.5, lb_in: r.lb_req_in, fcperp_psi: 625, near_end: "yes" });
  assert.ok(near(atReq.fc_perp_psi, 625), "stress at the required length = Fc_perp");
});

test("Bad inputs are refused", () => {
  assert.ok(computeWoodBearingPerpendicular({ r_lb: 0, b_in: 1.5, lb_in: 1.5 }).error, "zero reaction refused");
  assert.ok(computeWoodBearingPerpendicular({ r_lb: 800, b_in: 0, lb_in: 1.5 }).error, "zero width refused");
  assert.ok(computeWoodBearingPerpendicular({ r_lb: 800, b_in: 1.5, lb_in: 1.5, near_end: "maybe" }).error, "bad near_end refused");
});
