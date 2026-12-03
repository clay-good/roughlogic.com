// NDS 3.4 compression-side end-notch shear: value-pin (calc-construction.js).
//
// computeWoodBeamCompressionNotch applies NDS Eq. 3.4-5 for a notch on the
// compression side at the end of a bending member: an effective depth
// de = d - ((d - dn)/dn)*e (e capped at dn) carries the shear Vr = (2/3)*Fv'*b*de,
// compared against the tension-side notch Vr' = (2/3)*Fv'*b*dn*(dn/d)^2. Only the
// generic sweeps drove it. The formula and the 2/5 notch-depth limit are the NDS
// 3.4.3 values, authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWoodBeamCompressionNotch } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Compression notch example matches NDS Eq. 3.4-5", () => {
  const r = computeWoodBeamCompressionNotch({ fv_prime_psi: 180, b_in: 3.5, d_in: 11.25, dn_in: 9.25, e_in: 4, v_applied_lb: 2000 });
  const de = 11.25 - ((11.25 - 9.25) / 9.25) * 4;
  assert.ok(near(r.de_in ?? de, de), "effective depth sanity");
  assert.ok(near(r.vr_lb, (2 / 3) * 180 * 3.5 * de), "Vr = (2/3)*Fv'*b*de");
  assert.ok(near(r.vr_lb, 4361.756756756757, 1e-6), "Vr = 4362 lb");
  assert.ok(near(r.fv_psi, (3 * 2000) / (2 * 3.5 * de)), "fv on the effective depth");
  assert.ok(near(r.dcr, 2000 / r.vr_lb), "DCR = V/Vr");
});

test("Self-consistency: a notch right at the support (e=0) leaves the full depth", () => {
  const r = computeWoodBeamCompressionNotch({ fv_prime_psi: 180, b_in: 3.5, d_in: 11.25, dn_in: 9.25, e_in: 0 });
  // de = d - 0 = d: the compression notch at the support does not reduce the shear section.
  assert.ok(near(r.vr_lb, (2 / 3) * 180 * 3.5 * 11.25), "Vr at e=0 is the full-depth capacity");
  assert.ok(near(r.vr_lb, 4725), "4725 lb = the unnotched Vr");
});

test("Self-consistency: at e = dn the effective depth collapses to dn", () => {
  const r = computeWoodBeamCompressionNotch({ fv_prime_psi: 180, b_in: 3.5, d_in: 11.25, dn_in: 9.25, e_in: 9.25 });
  // de = d - ((d-dn)/dn)*dn = d - (d - dn) = dn.
  assert.ok(near(r.vr_lb, (2 / 3) * 180 * 3.5 * 9.25), "Vr uses de = dn here");
  // And e beyond dn is capped, so it stays at dn.
  const far = computeWoodBeamCompressionNotch({ fv_prime_psi: 180, b_in: 3.5, d_in: 11.25, dn_in: 9.25, e_in: 30 });
  assert.ok(near(far.vr_lb, r.vr_lb), "e is capped at dn");
});

test("Compression notch is far less severe than the same tension-side notch", () => {
  const r = computeWoodBeamCompressionNotch({ fv_prime_psi: 180, b_in: 3.5, d_in: 11.25, dn_in: 9.25, e_in: 0 });
  assert.ok(near(r.vr_tension_lb, (2 / 3) * 180 * 3.5 * 9.25 * (9.25 / 11.25) ** 2), "tension-side Vr'");
  assert.ok(near(r.vr_tension_lb, 2626.4518518518516, 1e-6), "Vr' = 2626 lb");
  assert.ok(r.relief_factor > 1, "the compression notch carries more than the tension notch");
  assert.ok(near(r.relief_factor, r.vr_lb / r.vr_tension_lb), "relief = Vr / Vr'");
});

test("A notch deeper than 2/5 of the depth is refused (NDS limit)", () => {
  // d 12, dn 6: removes 1/2 the depth, beyond the 2/5 compression-notch limit.
  assert.ok(computeWoodBeamCompressionNotch({ fv_prime_psi: 180, b_in: 3.5, d_in: 12, dn_in: 6, e_in: 2 }).error, "half-depth notch refused");
  // d 12, dn 7.2: removes exactly 2/5, at the limit, allowed.
  assert.ok(!computeWoodBeamCompressionNotch({ fv_prime_psi: 180, b_in: 3.5, d_in: 12, dn_in: 7.2, e_in: 2 }).error, "2/5 notch allowed");
});

test("Bad geometry is refused", () => {
  assert.ok(computeWoodBeamCompressionNotch({ fv_prime_psi: 180, b_in: 3.5, d_in: 9, dn_in: 11, e_in: 2 }).error, "dn > d refused");
  assert.ok(computeWoodBeamCompressionNotch({ fv_prime_psi: 0, b_in: 3.5, d_in: 11.25, dn_in: 9.25, e_in: 2 }).error, "zero Fv' refused");
  assert.ok(computeWoodBeamCompressionNotch({ fv_prime_psi: 180, b_in: 3.5, d_in: 11.25, dn_in: 9.25, e_in: -1 }).error, "negative e refused");
});
