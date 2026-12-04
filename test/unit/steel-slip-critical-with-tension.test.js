// Slip-critical resistance with applied tension (AISC J3.9/J3.10): value-pin (calc-steel.js).
//
// computeSlipCriticalWithTension: applied tension relieves the clamping force, so slip resistance drops by
//   ksc = 1 - Tu/(Du Tb nb) (LRFD) and ksc_asd = 1 - 1.5 Ta/(Du Tb nb) (ASD, Eq. J3-5b); the base slip value
//   comes from Rn = mu Du hf Tb ns. Only the generic sweeps drove it. The interaction is authored here from
//   AISC 360, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSlipCriticalWithTension as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("mu 0.30, Tb 28 kip, 1 bolt, 10 kip tension -> ksc 0.684, 6.49 kip reduced LRFD, 31.6% loss", () => {
  const r = compute({ mu: 0.30, tb_kip: 28, ns: 1, n: 1, hf: 1.0, du: 1.13, applied_tension_kip: 10 });
  const clamp = 1.13 * 28 * 1;
  assert.ok(near(r.clamp_total_kip, clamp), "Du Tb nb = mean installed pretension");
  assert.ok(near(r.ksc, 1 - 10 / clamp), "LRFD ksc = 1 - Tu/(Du Tb nb)");
  assert.ok(near(r.ksc_asd, 1 - 1.5 * 10 / clamp), "ASD ksc = 1 - 1.5 Ta/(Du Tb nb)");
  assert.ok(near(r.unreduced_rn_bolt_kip, 0.30 * 1.13 * 1.0 * 28 * 1), "base Rn = mu Du hf Tb ns");
  assert.ok(near(r.reduced_rn_bolt_kip, (0.30 * 1.13 * 1.0 * 28 * 1) * (1 - 10 / clamp)), "Rn x ksc");
  assert.ok(near(r.loss_pct, (1 - (1 - 10 / clamp)) * 100), "31.6% loss");
  assert.equal(r.fully_relieved, false, "clamp not consumed");
});

test("Tension equal to the full mean pretension relieves the joint entirely (ksc -> 0)", () => {
  const clamp = 1.13 * 28 * 1;
  const r = compute({ mu: 0.30, tb_kip: 28, ns: 1, n: 1, du: 1.13, applied_tension_kip: clamp });
  assert.ok(near(r.ksc, 0), "no slip resistance left");
  assert.equal(r.fully_relieved, true);
});

test("Shear alone (zero tension) leaves the base slip resistance unreduced", () => {
  const r = compute({ mu: 0.30, tb_kip: 28, ns: 1, n: 1, du: 1.13, applied_tension_kip: 0 });
  assert.ok(near(r.ksc, 1), "ksc = 1 at zero tension");
  assert.ok(near(r.reduced_rn_bolt_kip, r.unreduced_rn_bolt_kip));
});

test("Guards: negative applied tension", () => {
  assert.ok(compute({ mu: 0.30, tb_kip: 28, applied_tension_kip: -5 }).error, "negative tension refused");
});
