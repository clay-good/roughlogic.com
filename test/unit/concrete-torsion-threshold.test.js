// ACI 318-19 torsion thresholds: value-pin (calc-concrete.js).
//
// computeConcreteTorsionThreshold is ACI 318-19 22.7.4.1: the threshold torsion
// Tth = lambda*sqrt(f'c)*(Acp^2/pcp) with Acp = b*h and pcp = 2(b+h), the
// neglect limit phi*Tth (phi = 0.75), and the cracking torsion Tcr = 4*Tth,
// with sqrt(f'c) capped at 100 psi (22.7). Only the generic bounds sweeps drove
// it; no test pinned the values. These are the ACI 22.7 equations, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteTorsionThreshold } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Tth = lambda sqrt(f'c) (Acp^2/pcp), with the neglect and cracking ratios", () => {
  const r = computeConcreteTorsionThreshold({ fc_psi: 4000, b_in: 12, h_in: 20, lambda: 1.0 });
  assert.ok(near(r.acp_in2, 12 * 20), "Acp = b h = 240 in^2");
  assert.ok(near(r.pcp_in, 2 * (12 + 20)), "pcp = 2(b+h) = 64 in");
  const tth = 1.0 * Math.sqrt(4000) * (240 * 240 / 64);
  assert.ok(near(r.tth_inlb, tth), "Tth formula");
  assert.ok(Math.abs(r.tth_inlb - 56921) < 1, `Tth ~56,921 in-lb, got ${r.tth_inlb}`);
  assert.ok(near(r.neglect_inlb, 0.75 * r.tth_inlb), "neglect limit = phi Tth, phi 0.75");
  assert.ok(near(r.tcr_inlb, 4 * r.tth_inlb), "Tcr = 4 Tth");
});

test("sqrt(f'c) is frozen at the 100 psi cap above 10,000 psi", () => {
  const at10k = computeConcreteTorsionThreshold({ fc_psi: 10000, b_in: 12, h_in: 20 });
  const at16k = computeConcreteTorsionThreshold({ fc_psi: 16000, b_in: 12, h_in: 20 });
  assert.ok(near(at10k.tth_inlb, 100 * (240 * 240 / 64)), "Tth uses sqrt capped at 100");
  assert.ok(near(at16k.tth_inlb, at10k.tth_inlb), "Tth does not rise past f'c = 10,000 psi");
});

test("Lightweight lambda scales Tth linearly", () => {
  const nw = computeConcreteTorsionThreshold({ fc_psi: 4000, b_in: 12, h_in: 20, lambda: 1.0 });
  const lw = computeConcreteTorsionThreshold({ fc_psi: 4000, b_in: 12, h_in: 20, lambda: 0.75 });
  assert.ok(near(lw.tth_inlb, 0.75 * nw.tth_inlb), "lambda 0.75 -> 0.75 Tth");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteTorsionThreshold({ fc_psi: 0, b_in: 12, h_in: 20 }).error, "f'c <= 0");
  assert.ok(computeConcreteTorsionThreshold({ fc_psi: 4000, b_in: 0, h_in: 20 }).error, "b <= 0");
  assert.ok(computeConcreteTorsionThreshold({ fc_psi: 4000, b_in: 12, h_in: 0 }).error, "h <= 0");
  assert.ok(computeConcreteTorsionThreshold({ fc_psi: 4000, b_in: 12, h_in: 20, lambda: 1.5 }).error, "lambda > 1");
});
