// NDS 3.4 wood beam shear + tension-side end-notch: value-pin (calc-construction.js).
//
// computeWoodBeamShear gives the rectangular-section shear capacity
// Vr = (2/3)*Fv'*b*d, the NDS 3.4.3.2 tension-side end-notch capacity
// Vr' = (2/3)*Fv'*b*dn*(dn/d)^2, the actual net-section shear stress
// fv = 3V/(2*b*dn), and the demand/capacity ratio V/Vr'. Only the generic
// sweeps drove it. The 2/3 and 3/2 coefficients and the (dn/d)^2 reduction
// are the NDS 3.4.2 / 3.4.3.2 values, authored here from the standard.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWoodBeamShear } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2x12 example matches the NDS 3.4 recompute", () => {
  const r = computeWoodBeamShear({ fv_prime_psi: 180, b_in: 3.5, d_in: 11.25, dn_in: 9.25, v_applied_lb: 2000 });
  assert.ok(near(r.vr_lb, (2 / 3) * 180 * 3.5 * 11.25), "Vr = (2/3)Fv'bd");
  assert.ok(near(r.vr_lb, 4725), "Vr = 4725 lb");
  assert.ok(near(r.ratio, 9.25 / 11.25), "dn/d");
  assert.ok(near(r.vr_notch_lb, (2 / 3) * 180 * 3.5 * 9.25 * (9.25 / 11.25) ** 2), "Vr' with the (dn/d)^2 reduction");
  assert.ok(near(r.vr_notch_lb, 2626.4518518518516), "Vr' = 2626.45 lb");
  assert.ok(near(r.fv_psi, (3 * 2000) / (2 * 3.5 * 9.25)), "fv = 3V/(2 b dn)");
  assert.ok(near(r.fv_psi, 92.66409266409266), "fv = 92.66 psi");
  assert.ok(near(r.dcr, 2000 / r.vr_notch_lb), "DCR = V/Vr'");
  assert.ok(near(r.dcr, 0.76149, 1e-4), "DCR = 0.76");
});

test("The actual shear stress uses the NET depth, not the full depth", () => {
  // fv at the notch (dn 9.25) is higher than it would be over the full 11.25 in depth.
  const r = computeWoodBeamShear({ fv_prime_psi: 180, b_in: 3.5, d_in: 11.25, dn_in: 9.25, v_applied_lb: 2000 });
  const overFull = (3 * 2000) / (2 * 3.5 * 11.25);
  assert.ok(r.fv_psi > overFull, "the notch raises the stress");
  assert.ok(near(r.fv_psi, (3 * 2000) / (2 * 3.5 * 9.25)), "computed on dn");
});

test("Self-consistency: an unnotched end (dn = d) collapses to the full capacity", () => {
  const r = computeWoodBeamShear({ fv_prime_psi: 180, b_in: 3.5, d_in: 11.25, dn_in: 11.25, v_applied_lb: 2000 });
  assert.ok(near(r.ratio, 1), "dn/d = 1");
  assert.ok(near(r.vr_notch_lb, r.vr_lb), "the (dn/d)^2 notch rule gives back Vr when dn = d");
  assert.ok(near(r.vr_notch_lb, 4725), "4725 lb");
});

test("A deeper notch cuts capacity by the square of the depth ratio", () => {
  const full = computeWoodBeamShear({ fv_prime_psi: 180, b_in: 3.5, d_in: 12, dn_in: 12 }).vr_notch_lb;
  const half = computeWoodBeamShear({ fv_prime_psi: 180, b_in: 3.5, d_in: 12, dn_in: 6 }).vr_notch_lb;
  // dn halved: factor dn*(dn/d)^2 scales by (1/2)*(1/2)^2 = 1/8.
  assert.ok(near(half / full, 1 / 8), "halving the net depth leaves one-eighth the capacity");
});

test("No applied shear leaves fv and DCR null; bad geometry refused", () => {
  const noLoad = computeWoodBeamShear({ fv_prime_psi: 180, b_in: 3.5, d_in: 11.25, dn_in: 9.25 });
  assert.equal(noLoad.fv_psi, null, "fv null without a load");
  assert.equal(noLoad.dcr, null, "DCR null without a load");
  assert.ok(computeWoodBeamShear({ fv_prime_psi: 180, b_in: 3.5, d_in: 9, dn_in: 11 }).error, "dn > d refused");
  assert.ok(computeWoodBeamShear({ fv_prime_psi: 180, b_in: 3.5, d_in: 11.25, dn_in: 9.25, v_applied_lb: -1 }).error, "negative shear refused");
  assert.ok(computeWoodBeamShear({ fv_prime_psi: 0, b_in: 3.5, d_in: 11.25, dn_in: 9.25 }).error, "zero Fv' refused");
});
